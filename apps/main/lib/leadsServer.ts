import "server-only";

import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { recoverMessageAddress, type Address, type Hex } from "viem";
import { addressForLicenseId, getTotalLicenses, hub, lookupClient, type LicenseTuple } from "./lookup";
import { getSupabaseAdmin } from "./supabase-admin";
import { ATTRIBUTION_LOCK_MS, LEAD_STATUSES, OPEN_STATUSES, type LeadQuality, type LeadStatus } from "./leadData";
import { LEAD_MAX_AGE_MS, LEAD_MAX_SKEW_MS, maskEmail, maskPhone, whatsappLink, type LeadFields, type MemberLead, type RefCode } from "./leads";

// Server side of the lead system: the signed cookie, wallet signatures, attribution, de-duplication, closer assignment,
// chain verification and notifications. Every database call goes through the service role; no table is readable from
// the browser.

// ---------------------------------------------------------------- types

export type LeadRow = {
  id: string;
  created_at: string;
  updated_at: string;
  full_name: string;
  phone: string;
  email: string;
  country: string;
  state_city: string;
  age_bracket: string;
  heard_from: string | null;
  origin: "gate" | "member" | "profile" | "manual";
  src: string | null;
  submitted_by: string | null;
  how_they_know: string | null;
  notes: string | null;
  referrer_wallet: string | null;
  referrer_license_id: number | null;
  referrer_set_at: string | null;
  referrer_locked_until: string | null;
  wallet: string | null;
  license_id: number | null;
  highest_package: number | null;
  converted_at: string | null;
  chain_synced_at: string | null;
  status: LeadStatus;
  quality: LeadQuality;
  closer_id: string | null;
  last_contact_at: string | null;
  consent_at: string;
  signed_at: number | null;
};

export type CloserRow = { id: string; name: string; telegram_chat_id: string | null; whatsapp: string | null; active: boolean; created_at: string };

export class LeadError extends Error {
  constructor(
    message: string,
    public status: number,
    public field?: string,
  ) {
    super(message);
  }
}

const LEADS = "leads";
const EVENTS = "lead_events";
const CLOSERS = "closers";
const db = () => getSupabaseAdmin();
const lower = (s: string) => s.toLowerCase();
const nowIso = () => new Date().toISOString();

// ---------------------------------------------------------------- the signed cookie

export const LEAD_COOKIE = "rico_lead";
export const leadCookieOptions = { httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 365 };

const cookieKey = () =>
  process.env.LEAD_COOKIE_SECRET || createHash("sha256").update(`${process.env.SUPABASE_SERVICE_ROLE_KEY ?? ""}|rico-lead-cookie`).digest("hex");
const mac = (id: string) => createHmac("sha256", cookieKey()).update(id).digest("hex").slice(0, 40);

/** "<lead id>.<signature>": proves this browser submitted the form, nothing more. */
export const signLeadCookie = (leadId: string) => `${leadId}.${mac(leadId)}`;

export function readLeadCookie(value: string | undefined | null): string | null {
  if (!value) return null;
  const i = value.lastIndexOf(".");
  if (i < 1) return null;
  const id = value.slice(0, i);
  const sig = value.slice(i + 1);
  if (!/^[0-9a-f-]{36}$/.test(id)) return null;
  const expected = mac(id);
  if (sig.length !== expected.length) return null;
  return timingSafeEqual(Buffer.from(sig), Buffer.from(expected)) ? id : null;
}

// ---------------------------------------------------------------- wallet signatures

export type SigResult = { ok: true; wallet: string } | { ok: false; status: 400 | 401; error: string };

/** Checks that `wallet` signed exactly `message`, and that the signature is recent. */
export async function verifyWalletMessage(input: { wallet: unknown; message: string; signature: unknown; issuedAt: unknown; now?: number }): Promise<SigResult> {
  const { wallet, message, signature, issuedAt, now = Date.now() } = input;
  if (typeof wallet !== "string" || !/^0x[0-9a-fA-F]{40}$/.test(wallet)) return { ok: false, status: 400, error: "That is not a valid wallet address." };
  if (typeof issuedAt !== "number" || !Number.isFinite(issuedAt) || typeof signature !== "string" || !/^0x[0-9a-fA-F]+$/.test(signature)) {
    return { ok: false, status: 401, error: "Sign with your wallet to continue." };
  }
  const age = now - issuedAt;
  if (age > LEAD_MAX_AGE_MS || age < -LEAD_MAX_SKEW_MS) return { ok: false, status: 401, error: "That signature has expired. Sign again." };
  try {
    const signer = await recoverMessageAddress({ message, signature: signature as Hex });
    if (lower(signer) !== lower(wallet)) return { ok: false, status: 401, error: "That signature does not match this wallet." };
    return { ok: true, wallet: lower(wallet) };
  } catch {
    return { ok: false, status: 401, error: "The signature could not be verified." };
  }
}

// ---------------------------------------------------------------- tiny per-instance throttle

const hits = new Map<string, number[]>();
/** True when `key` has been used more than `max` times within `windowMs`. */
export function throttled(key: string, max: number, windowMs: number): boolean {
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  recent.push(now);
  hits.set(key, recent);
  if (hits.size > 8000) hits.clear();
  return recent.length > max;
}

// ---------------------------------------------------------------- the chain

const ZERO = /^0x0{40}$/i;
const TIERS = 12;

export type ChainFacts = { licenseId: number; sponsor: string | null; sponsorLicenseId: number | null; highestPackage: number };

/** What the franchise hub says about a wallet: its license, its sponsor and the highest package it holds on either track. */
export async function readChain(wallet: string): Promise<ChainFacts> {
  const lic = (await lookupClient.readContract({ ...hub, functionName: "licenses", args: [wallet as Address] })) as LicenseTuple;
  const licenseId = Number(lic[0]);
  if (licenseId === 0) return { licenseId: 0, sponsor: null, sponsorLicenseId: null, highestPackage: 0 };

  const calls = [1, 2].flatMap((track) => Array.from({ length: TIERS }, (_, i) => ({ ...hub, functionName: "isPackageActive", args: [wallet as Address, track, i + 1] }) as const));
  const [sponsorLic, tiers] = await Promise.all([
    ZERO.test(lic[1]) ? Promise.resolve(null) : (lookupClient.readContract({ ...hub, functionName: "licenses", args: [lic[1]] }) as Promise<LicenseTuple>),
    lookupClient.multicall({ contracts: calls as never, allowFailure: true }),
  ]);
  let highest = 0;
  (tiers as { status: string; result?: unknown }[]).forEach((r, i) => {
    if (r.status === "success" && r.result === true) highest = Math.max(highest, (i % TIERS) + 1);
  });
  return { licenseId, sponsor: ZERO.test(lic[1]) ? null : lower(lic[1]), sponsorLicenseId: sponsorLic ? Number(sponsorLic[0]) : null, highestPackage: highest };
}

/** The member's license id on the hub, or 0 when the wallet holds no license. */
export async function licenseIdOf(wallet: string): Promise<number> {
  const lic = (await lookupClient.readContract({ ...hub, functionName: "licenses", args: [wallet as Address] })) as LicenseTuple;
  return Number(lic[0]);
}

/** Turns a referral code (wallet or license number) into a registered license holder, or null when there is none. */
export async function resolveReferrer(code: RefCode): Promise<{ wallet: string; licenseId: number } | null> {
  if (code.kind === "none" || code.kind === "invalid") return null;
  const wallet = code.kind === "address" ? code.address : await addressForLicenseId(code.id);
  if (!wallet) return null;
  const lic = (await lookupClient.readContract({ ...hub, functionName: "licenses", args: [wallet as Address] })) as LicenseTuple;
  const id = Number(lic[0]);
  return id > 0 ? { wallet: lower(wallet), licenseId: id } : null;
}

// ---------------------------------------------------------------- events, closers, notifications

async function addEvent(leadId: string, type: string, actor: string | null, data?: Record<string, unknown>) {
  try {
    await db().from(EVENTS).insert({ lead_id: leadId, type, actor, data: data ?? null });
  } catch (e) {
    console.error("lead event failed", type, e);
  }
}

const OPEN = new Set<string>(OPEN_STATUSES);

/** The active closer with the fewest open leads, so new leads spread evenly. */
async function pickCloser(): Promise<CloserRow | null> {
  const { data: closers, error } = await db().from(CLOSERS).select("*").eq("active", true);
  if (error) throw error;
  const list = (closers ?? []) as CloserRow[];
  if (list.length === 0) return null;
  const { data: open, error: e2 } = await db().from(LEADS).select("closer_id").in("status", [...OPEN_STATUSES]).not("closer_id", "is", null).limit(50000);
  if (e2) throw e2;
  const load = new Map<string, number>();
  for (const r of (open ?? []) as { closer_id: string }[]) load.set(r.closer_id, (load.get(r.closer_id) ?? 0) + 1);
  return list.sort((a, b) => (load.get(a.id) ?? 0) - (load.get(b.id) ?? 0) || a.created_at.localeCompare(b.created_at))[0];
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

async function sendTelegram(chatId: string, text: string) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) throw new Error("TELEGRAM_BOT_TOKEN is not set");
  const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, text, parse_mode: "HTML", disable_web_page_preview: true }),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`Telegram ${res.status}`);
}

/** Tells the assigned closer about a new lead. Never throws: a Telegram problem must not lose a lead. */
async function notifyCloser(closer: CloserRow | null, lead: LeadRow, note: string) {
  if (!closer?.telegram_chat_id) return;
  const lines = [
    `🆕 <b>${esc(note)}</b>`,
    `${esc(lead.full_name)} · ${esc(lead.country)} · ${esc(lead.state_city)}`,
    `📱 <a href="${whatsappLink(lead.phone)}">${esc(lead.phone)}</a>`,
    `✉️ ${esc(lead.email)}`,
    `Age ${esc(lead.age_bracket)}${lead.heard_from ? ` · heard via ${esc(lead.heard_from)}` : ""}${lead.src ? ` · channel ${esc(lead.src)}` : ""}`,
    lead.referrer_license_id ? `Referred by license #${lead.referrer_license_id}` : "No referrer (direct)",
  ];
  if (lead.how_they_know) lines.push(`Knows them: ${esc(lead.how_they_know)}`);
  if (lead.notes) lines.push(`Notes: ${esc(lead.notes.slice(0, 300))}`);
  try {
    await sendTelegram(closer.telegram_chat_id, lines.join("\n"));
  } catch (e) {
    console.error("closer notification failed", e);
    await addEvent(lead.id, "notify_failed", null, { closer: closer.name });
  }
}

async function assignAndNotify(lead: LeadRow, note: string): Promise<LeadRow> {
  let closer: CloserRow | null = null;
  try {
    closer = await pickCloser();
  } catch (e) {
    console.error("closer assignment failed", e);
  }
  if (!closer) return lead;
  const { data } = await db().from(LEADS).update({ closer_id: closer.id }).eq("id", lead.id).select("*").single();
  const updated = (data as LeadRow | null) ?? { ...lead, closer_id: closer.id };
  await addEvent(lead.id, "assigned", null, { closer: closer.name });
  await notifyCloser(closer, updated, note);
  return updated;
}

// ---------------------------------------------------------------- attribution

export type Ref = { wallet: string; licenseId: number };

type RefPatch = { referrer_wallet: string; referrer_license_id: number; referrer_set_at: string; referrer_locked_until: string };

/**
 * Decides whether `incoming` should become the lead's referrer. The first referrer keeps the credit for 30 days; after
 * that, if the person has not registered yet, a newer referrer may take over. Someone who has a license is never moved.
 */
export function decideReferrer(lead: LeadRow | null, incoming: Ref | null, now = Date.now()): { patch: RefPatch | null; outcome: "set" | "kept" | "changed" | "none" } {
  if (!incoming) return { patch: null, outcome: "none" };
  if (lead?.wallet && lead.wallet === incoming.wallet) return { patch: null, outcome: "none" }; // never your own referrer
  const mk = (): RefPatch => ({
    referrer_wallet: incoming.wallet,
    referrer_license_id: incoming.licenseId,
    referrer_set_at: new Date(now).toISOString(),
    referrer_locked_until: new Date(now + ATTRIBUTION_LOCK_MS).toISOString(),
  });
  if (!lead || !lead.referrer_wallet) return { patch: mk(), outcome: "set" };
  if (lead.referrer_wallet === incoming.wallet) return { patch: null, outcome: "kept" };
  const locked = lead.referrer_locked_until ? Date.parse(lead.referrer_locked_until) > now : false;
  if (locked || lead.license_id) return { patch: null, outcome: "kept" };
  return { patch: mk(), outcome: "changed" };
}

/** The referrer a registration must use: the one holding the lock, so the on-chain sponsor matches the database. */
export function lockedReferrerOf(lead: LeadRow | null, now = Date.now()): string | null {
  if (!lead?.referrer_wallet || !lead.referrer_locked_until || lead.license_id) return null;
  return Date.parse(lead.referrer_locked_until) > now ? lead.referrer_wallet : null;
}

// ---------------------------------------------------------------- lookups

export async function getLead(id: string): Promise<LeadRow | null> {
  const { data, error } = await db().from(LEADS).select("*").eq("id", id).maybeSingle();
  if (error) throw error;
  return (data as LeadRow | null) ?? null;
}

export async function getLeadByWallet(wallet: string): Promise<LeadRow | null> {
  const { data, error } = await db().from(LEADS).select("*").eq("wallet", lower(wallet)).maybeSingle();
  if (error) throw error;
  return (data as LeadRow | null) ?? null;
}

async function findByContact(phone: string, email: string): Promise<{ byPhone: LeadRow | null; byEmail: LeadRow | null }> {
  const [p, e] = await Promise.all([db().from(LEADS).select("*").eq("phone", phone).maybeSingle(), db().from(LEADS).select("*").eq("email", email).maybeSingle()]);
  if (p.error) throw p.error;
  if (e.error) throw e.error;
  return { byPhone: (p.data as LeadRow | null) ?? null, byEmail: (e.data as LeadRow | null) ?? null };
}

const fieldsToRow = (v: LeadFields) => ({
  full_name: v.fullName,
  phone: v.phone,
  email: v.email,
  country: v.country,
  state_city: v.stateCity,
  age_bracket: v.ageBracket,
  heard_from: v.heardFrom,
  how_they_know: v.howTheyKnow,
  notes: v.notes,
});

/** The patch that fills in anything the stored lead is missing, never overwriting what is already there. */
const fillBlanks = (lead: LeadRow, v: LeadFields, src: string | null) => {
  const p: Record<string, unknown> = {};
  if (!lead.heard_from && v.heardFrom) p.heard_from = v.heardFrom;
  if (!lead.src && src) p.src = src;
  if (!lead.how_they_know && v.howTheyKnow) p.how_they_know = v.howTheyKnow;
  if (!lead.notes && v.notes) p.notes = v.notes;
  return p;
};

// ---------------------------------------------------------------- Flow A and B: capture a lead

export type CaptureResult = {
  lead: LeadRow;
  created: boolean;
  /** An existing lead matched: nothing new was created. */
  duplicate: boolean;
  /** The existing referrer kept the credit (inside the 30-day lock). */
  referrerKept: boolean;
};

/**
 * Saves a lead from the public form (origin "gate") or from a member recommending a prospect (origin "member").
 * Phone and email are unique: a repeat never creates a second record, and the original referrer keeps the credit
 * for 30 days. On the public form an email or phone that matches *only one* existing record is refused, so a stranger
 * who knows one detail cannot attach themselves to someone else's record.
 */
export async function captureLead(input: { fields: LeadFields; src: string | null; ref: Ref | null; origin: "gate" | "member"; submittedBy?: string | null }): Promise<CaptureResult> {
  const { fields, src, ref, origin } = input;
  const submittedBy = input.submittedBy ?? null;

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const { byPhone, byEmail } = await findByContact(fields.phone, fields.email);
    const existing = byPhone ?? byEmail;

    if (existing) {
      if (origin === "gate" && !(byPhone && byEmail && byPhone.id === byEmail.id)) {
        throw new LeadError("That phone number or email is already registered. Use the exact phone and email you registered with.", 409);
      }
      const { patch, outcome } = decideReferrer(existing, ref);
      const update: Record<string, unknown> = { ...fillBlanks(existing, fields, src), ...(patch ?? {}) };
      let lead = existing;
      if (Object.keys(update).length > 0) {
        const { data, error } = await db().from(LEADS).update({ ...update, updated_at: nowIso() }).eq("id", existing.id).select("*").single();
        if (error) throw error;
        lead = data as LeadRow;
      }
      await addEvent(existing.id, origin === "member" ? "prospect_resubmitted" : "form_resubmitted", submittedBy, {
        referrer: outcome,
        incoming_referrer: ref?.licenseId ?? null,
        src,
      });
      if (outcome === "changed") await addEvent(existing.id, "referrer_changed", null, { from: existing.referrer_license_id, to: ref?.licenseId });
      return { lead, created: false, duplicate: true, referrerKept: outcome === "kept" };
    }

    const { patch } = decideReferrer(null, ref);
    const row = {
      ...fieldsToRow(fields),
      origin,
      src,
      submitted_by: submittedBy,
      status: "new_lead" as const,
      ...(patch ?? {}),
    };
    const { data, error } = await db().from(LEADS).insert(row).select("*").single();
    if (error) {
      if (error.code === "23505" && attempt === 0) continue; // two submissions raced: look again
      throw error;
    }
    let lead = data as LeadRow;
    await addEvent(lead.id, "created", submittedBy, { origin, src, referrer: ref?.licenseId ?? null });
    lead = await assignAndNotify(lead, origin === "member" ? "New prospect from a member" : "New lead");
    return { lead, created: true, duplicate: false, referrerKept: false };
  }
  throw new LeadError("Could not save your details. Please try again.", 500);
}

// ---------------------------------------------------------------- chain sync

/** Applies what the chain says to a lead: its license, highest package, conversion, and whether the sponsor matches. */
export async function syncLeadFromChain(lead: LeadRow, facts?: ChainFacts): Promise<LeadRow> {
  if (!lead.wallet) return lead;
  const chain = facts ?? (await readChain(lead.wallet));
  const patch: Record<string, unknown> = { chain_synced_at: nowIso() };
  const firstSeen = chain.licenseId > 0 && !lead.license_id;

  if (chain.licenseId > 0) {
    patch.license_id = chain.licenseId;
    patch.highest_package = chain.highestPackage;
    if (lead.status !== "converted") {
      patch.status = "converted";
      patch.converted_at = nowIso();
    }
    if (!lead.referrer_wallet && chain.sponsor && chain.sponsorLicenseId) {
      patch.referrer_wallet = chain.sponsor;
      patch.referrer_license_id = chain.sponsorLicenseId;
      patch.referrer_set_at = nowIso();
    }
  }
  const { data, error } = await db().from(LEADS).update(patch).eq("id", lead.id).select("*").single();
  if (error) throw error;
  if (firstSeen) {
    await addEvent(lead.id, "converted", null, { license: chain.licenseId, package: chain.highestPackage, sponsor: chain.sponsorLicenseId });
    if (lead.referrer_wallet && chain.sponsor && lead.referrer_wallet !== chain.sponsor) {
      await addEvent(lead.id, "referrer_mismatch", null, { database: lead.referrer_license_id, chain: chain.sponsorLicenseId });
    }
  } else if (chain.licenseId > 0 && chain.highestPackage !== lead.highest_package) {
    await addEvent(lead.id, "package_changed", null, { from: lead.highest_package, to: chain.highestPackage });
  }
  return data as LeadRow;
}

// ---------------------------------------------------------------- Flow A (after the wallet connects) and Flow C

/** Attaches a lead to the wallet that signed for it. */
export async function linkWallet(leadId: string, wallet: string, signedAt: number): Promise<LeadRow> {
  const lead = await getLead(leadId);
  if (!lead) throw new LeadError("We could not find your profile. Fill in the form again.", 404);
  const w = lower(wallet);
  if (lead.wallet && lead.wallet !== w) throw new LeadError("This profile is already linked to a different wallet.", 409);

  let linked = lead;
  if (!lead.wallet) {
    const { data, error } = await db().from(LEADS).update({ wallet: w, signed_at: signedAt, updated_at: nowIso() }).eq("id", leadId).select("*").single();
    if (error) {
      if (error.code === "23505") throw new LeadError("This wallet already has a different profile.", 409);
      throw error;
    }
    linked = data as LeadRow;
    await addEvent(leadId, "wallet_linked", w);
  }
  return syncLeadFromChain(linked);
}

/**
 * "Verify & Unlock" for wallet holders: the wallet owner saves their own profile. If the details match a lead that has
 * no wallet yet (both phone and email), that lead is claimed; any other overlap with someone else's record is refused.
 */
export async function syncProfile(wallet: string, fields: LeadFields, src: string | null, signedAt: number): Promise<{ lead: LeadRow; created: boolean }> {
  const w = lower(wallet);
  const own = await getLeadByWallet(w);

  if (own) {
    const { data, error } = await db()
      .from(LEADS)
      .update({
        full_name: fields.fullName,
        phone: fields.phone,
        email: fields.email,
        country: fields.country,
        state_city: fields.stateCity,
        age_bracket: fields.ageBracket,
        heard_from: fields.heardFrom ?? own.heard_from,
        signed_at: signedAt,
        updated_at: nowIso(),
      })
      .eq("id", own.id)
      .select("*")
      .single();
    if (error) {
      if (error.code === "23505") throw new LeadError("That phone number or email already belongs to a different profile.", 409);
      throw error;
    }
    await addEvent(own.id, "profile_updated", w);
    return { lead: await syncLeadFromChain(data as LeadRow), created: false };
  }

  const { byPhone, byEmail } = await findByContact(fields.phone, fields.email);
  const match = byPhone ?? byEmail;
  if (match) {
    const same = byPhone && byEmail && byPhone.id === byEmail.id;
    if (!same || (match.wallet && match.wallet !== w)) {
      throw new LeadError("That phone number or email already belongs to a different profile. Use the details you registered with, or contact support.", 409);
    }
    return { lead: await linkWallet(match.id, w, signedAt), created: false };
  }

  const { data, error } = await db()
    .from(LEADS)
    .insert({ ...fieldsToRow(fields), origin: "profile", src, wallet: w, signed_at: signedAt, status: "new_lead" })
    .select("*")
    .single();
  if (error) {
    if (error.code === "23505") throw new LeadError("That phone number or email already belongs to a different profile.", 409);
    throw error;
  }
  let lead = data as LeadRow;
  await addEvent(lead.id, "created", w, { origin: "profile" });
  lead = await syncLeadFromChain(lead);
  // A wallet with no license is a prospect like any other: hand it to a closer.
  if (!lead.license_id) lead = await assignAndNotify(lead, "New lead (connected wallet, not registered yet)");
  return { lead, created: true };
}

// ---------------------------------------------------------------- Flow B: member portal

const PROSPECTS_PER_DAY = 50;

export async function prospectQuota(member: string): Promise<boolean> {
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { count, error } = await db().from(LEADS).select("id", { count: "exact", head: true }).eq("submitted_by", lower(member)).gte("created_at", since);
  if (error) throw error;
  return (count ?? 0) < PROSPECTS_PER_DAY;
}

export async function leadsOfMember(wallet: string): Promise<MemberLead[]> {
  const { data, error } = await db().from(LEADS).select("*").eq("referrer_wallet", lower(wallet)).order("created_at", { ascending: false }).limit(1000);
  if (error) throw error;
  return ((data ?? []) as LeadRow[]).map((l) => ({
    id: l.id,
    name: l.full_name,
    phoneMasked: maskPhone(l.phone),
    emailMasked: maskEmail(l.email),
    country: l.country,
    status: l.status,
    quality: l.quality,
    origin: l.origin,
    src: l.src,
    createdAt: l.created_at,
    convertedAt: l.converted_at,
    highestPackage: l.highest_package,
    lockedUntil: l.referrer_locked_until,
  }));
}

// ---------------------------------------------------------------- admin

export const STATUS_KEYS = LEAD_STATUSES.map((s) => s.key) as LeadStatus[];

export type LeadFilters = { status?: string; src?: string; closerId?: string; q?: string; from?: string; to?: string; limit?: number; offset?: number };

export async function adminList(f: LeadFilters): Promise<{ rows: LeadRow[]; total: number }> {
  const limit = Math.min(Math.max(f.limit ?? 100, 1), 1000);
  let q = db().from(LEADS).select("*", { count: "exact" }).order("created_at", { ascending: false }).range(f.offset ?? 0, (f.offset ?? 0) + limit - 1);
  if (f.status && STATUS_KEYS.includes(f.status as LeadStatus)) q = q.eq("status", f.status);
  if (f.src) q = f.src === "(none)" ? q.is("src", null) : q.eq("src", f.src);
  if (f.closerId) q = f.closerId === "(none)" ? q.is("closer_id", null) : q.eq("closer_id", f.closerId);
  if (f.from) q = q.gte("created_at", f.from);
  if (f.to) q = q.lte("created_at", f.to);
  if (f.q) {
    const needle = f.q.replace(/[%,()*]/g, " ").trim();
    if (needle) q = q.or(`full_name.ilike.%${needle}%,phone.ilike.%${needle}%,email.ilike.%${needle}%,state_city.ilike.%${needle}%`);
  }
  const { data, count, error } = await q;
  if (error) throw error;
  return { rows: (data ?? []) as LeadRow[], total: count ?? 0 };
}

export async function adminEvents(leadId: string) {
  const { data, error } = await db().from(EVENTS).select("at, type, actor, data").eq("lead_id", leadId).order("at", { ascending: false }).limit(100);
  if (error) throw error;
  return (data ?? []) as { at: string; type: string; actor: string | null; data: Record<string, unknown> | null }[];
}

export async function adminUpdate(input: { id: string; status?: string; quality?: string; closerId?: string | null; note?: string }, actor: string): Promise<LeadRow> {
  const lead = await getLead(input.id);
  if (!lead) throw new LeadError("That lead no longer exists.", 404);
  const patch: Record<string, unknown> = { updated_at: nowIso() };
  const events: [string, Record<string, unknown>][] = [];

  if (input.status !== undefined) {
    if (!STATUS_KEYS.includes(input.status as LeadStatus)) throw new LeadError("Unknown status.", 400);
    if (input.status !== lead.status) {
      patch.status = input.status;
      if (input.status === "contacted") patch.last_contact_at = nowIso();
      if (input.status === "converted" && !lead.converted_at) patch.converted_at = nowIso();
      events.push(["status_changed", { from: lead.status, to: input.status }]);
    }
  }
  if (input.quality !== undefined) {
    if (!["unrated", "hot", "warm", "cold"].includes(input.quality)) throw new LeadError("Unknown quality.", 400);
    if (input.quality !== lead.quality) {
      patch.quality = input.quality;
      events.push(["quality_changed", { from: lead.quality, to: input.quality }]);
    }
  }
  if (input.closerId !== undefined && input.closerId !== lead.closer_id) {
    patch.closer_id = input.closerId;
    events.push(["reassigned", { to: input.closerId }]);
  }
  if (input.note?.trim()) events.push(["note", { text: input.note.trim().slice(0, 1000) }]);

  let updated = lead;
  if (Object.keys(patch).length > 1) {
    const { data, error } = await db().from(LEADS).update(patch).eq("id", lead.id).select("*").single();
    if (error) throw error;
    updated = data as LeadRow;
  }
  for (const [type, data] of events) await addEvent(lead.id, type, actor, data);
  return updated;
}

export async function listClosers(): Promise<CloserRow[]> {
  const { data, error } = await db().from(CLOSERS).select("*").order("created_at", { ascending: true });
  if (error) throw error;
  return (data ?? []) as CloserRow[];
}

export async function saveCloser(input: { id?: string; name: string; telegramChatId?: string | null; active?: boolean }): Promise<CloserRow> {
  const name = input.name.replace(/\s+/g, " ").trim();
  if (name.length < 2 || name.length > 80) throw new LeadError("Enter the closer's name.", 400);
  const chat = input.telegramChatId?.trim() || null;
  if (chat && !/^-?\d{4,20}$/.test(chat)) throw new LeadError("A Telegram chat id is a number, e.g. 123456789.", 400);
  const row = { name, telegram_chat_id: chat, ...(input.active === undefined ? {} : { active: input.active }) };
  const q = input.id ? db().from(CLOSERS).update(row).eq("id", input.id) : db().from(CLOSERS).insert(row);
  const { data, error } = await q.select("*").single();
  if (error) throw error;
  return data as CloserRow;
}

/** Re-reads the chain for linked leads that are not fully converted yet, oldest check first. */
export async function adminSync(limit = 150): Promise<{ checked: number; converted: number }> {
  const { data, error } = await db()
    .from(LEADS)
    .select("*")
    .not("wallet", "is", null)
    .or("license_id.is.null,highest_package.lt.12")
    .order("chain_synced_at", { ascending: true, nullsFirst: true })
    .limit(Math.min(limit, 300));
  if (error) throw error;
  let converted = 0;
  for (const lead of (data ?? []) as LeadRow[]) {
    try {
      const before = lead.license_id;
      const after = await syncLeadFromChain(lead);
      if (!before && after.license_id) converted += 1;
    } catch (e) {
      console.error("lead sync failed", lead.id, e);
    }
  }
  return { checked: (data ?? []).length, converted };
}

export type Overview = {
  total: number;
  last24h: number;
  last7d: number;
  byStatus: Record<string, number>;
  conversionRate: number;
  unassigned: number;
  bySrc: { key: string; leads: number; converted: number }[];
  byHeard: { key: string; leads: number; converted: number }[];
  byOrigin: { key: string; leads: number; converted: number }[];
  byQuality: Record<string, number>;
  byCloser: { id: string; name: string; open: number; total: number; converted: number }[];
  topReferrers: { wallet: string; licenseId: number | null; leads: number; converted: number }[];
  packages: Record<string, number>;
  coverage: { members: number; profiles: number; percent: number };
  linked: number;
};

export async function adminOverview(): Promise<Overview> {
  const cols = "status, src, heard_from, origin, closer_id, referrer_wallet, referrer_license_id, created_at, wallet, highest_package, quality, license_id";
  type Slim = Pick<LeadRow, "status" | "src" | "heard_from" | "origin" | "closer_id" | "referrer_wallet" | "referrer_license_id" | "created_at" | "wallet" | "highest_package" | "quality" | "license_id">;
  const rows: Slim[] = [];
  for (let from = 0; from < 50000; from += 1000) {
    const { data, error } = await db().from(LEADS).select(cols).order("created_at", { ascending: true }).range(from, from + 999);
    if (error) throw error;
    const page = (data ?? []) as Slim[];
    rows.push(...page);
    if (page.length < 1000) break;
  }
  const closers = await listClosers();

  const now = Date.now();
  const tally = (key: (r: Slim) => string) => {
    const m = new Map<string, { leads: number; converted: number }>();
    for (const r of rows) {
      const k = key(r);
      const e = m.get(k) ?? { leads: 0, converted: 0 };
      e.leads += 1;
      if (r.status === "converted") e.converted += 1;
      m.set(k, e);
    }
    return [...m.entries()].map(([key, v]) => ({ key, ...v })).sort((a, b) => b.leads - a.leads);
  };

  const byStatus: Record<string, number> = Object.fromEntries(STATUS_KEYS.map((k) => [k, 0]));
  const byQuality: Record<string, number> = { unrated: 0, hot: 0, warm: 0, cold: 0 };
  const packages: Record<string, number> = {};
  const refs = new Map<string, { licenseId: number | null; leads: number; converted: number }>();
  const closerStats = new Map<string, { total: number; open: number; converted: number }>();

  for (const r of rows) {
    byStatus[r.status] = (byStatus[r.status] ?? 0) + 1;
    byQuality[r.quality] = (byQuality[r.quality] ?? 0) + 1;
    if (r.highest_package) packages[String(r.highest_package)] = (packages[String(r.highest_package)] ?? 0) + 1;
    if (r.referrer_wallet) {
      const e = refs.get(r.referrer_wallet) ?? { licenseId: r.referrer_license_id, leads: 0, converted: 0 };
      e.leads += 1;
      if (r.status === "converted") e.converted += 1;
      refs.set(r.referrer_wallet, e);
    }
    if (r.closer_id) {
      const c = closerStats.get(r.closer_id) ?? { total: 0, open: 0, converted: 0 };
      c.total += 1;
      if (OPEN.has(r.status)) c.open += 1;
      if (r.status === "converted") c.converted += 1;
      closerStats.set(r.closer_id, c);
    }
  }

  let members = 0;
  try {
    members = await getTotalLicenses();
  } catch {
    // the chain can be briefly unreachable; the rest of the overview still stands
  }
  const profiles = rows.filter((r) => r.wallet).length;

  return {
    total: rows.length,
    last24h: rows.filter((r) => now - Date.parse(r.created_at) < 86_400_000).length,
    last7d: rows.filter((r) => now - Date.parse(r.created_at) < 7 * 86_400_000).length,
    byStatus,
    conversionRate: rows.length ? (byStatus.converted ?? 0) / rows.length : 0,
    unassigned: rows.filter((r) => !r.closer_id && OPEN.has(r.status)).length,
    bySrc: tally((r) => r.src ?? "(none)"),
    byHeard: tally((r) => r.heard_from ?? "(not asked)"),
    byOrigin: tally((r) => r.origin),
    byQuality,
    byCloser: closers.map((c) => ({ id: c.id, name: c.name, ...(closerStats.get(c.id) ?? { total: 0, open: 0, converted: 0 }) })),
    topReferrers: [...refs.entries()].map(([wallet, v]) => ({ wallet, ...v })).sort((a, b) => b.leads - a.leads).slice(0, 15),
    packages,
    coverage: { members, profiles, percent: members ? Math.min(100, (profiles / members) * 100) : 0 },
    linked: profiles,
  };
}
