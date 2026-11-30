// Lead capture: validation, phone handling and the signed messages. Safe on the server and in the browser.
//
// A lead is a person's contact profile (name, WhatsApp number, email, place, age bracket) plus who brought them.
// Details only ever attach to a wallet after that wallet signs a message that shows them, so nobody can write to, or
// overwrite, someone else's profile.

import { cleanName, normalizeEmail } from "./festivalContact";
import {
  AGE_BRACKETS,
  CALLING_CODES,
  COUNTRY_CODES,
  COUNTRY_DIAL,
  HEARD_FROM,
  type AgeBracket,
  type HeardFrom,
} from "./leadData";

export type LeadFields = {
  fullName: string;
  /** International form, +2348012345678. */
  phone: string;
  email: string;
  /** ISO 3166-1 alpha-2, upper case. */
  country: string;
  stateCity: string;
  ageBracket: AgeBracket;
  heardFrom: HeardFrom | null;
  /** Prospect submissions only: how the member knows them. */
  howTheyKnow: string | null;
  notes: string | null;
};

export type LeadFieldName = keyof LeadFields | "ref" | "consent";
export type LeadParse = { ok: true; value: LeadFields } | { ok: false; field: LeadFieldName; error: string };

const fail = (field: LeadFieldName, error: string): LeadParse => ({ ok: false, field, error });

const PHONE_HINT = "Enter your WhatsApp number with its country code, e.g. 0801 234 5678 or +1 415 555 0123.";

// ---------------------------------------------------------------- phone

export type PhoneResult = { ok: true; value: string } | { ok: false; error: string };

/**
 * Returns the number in international form (+2348012345678) after checking that it starts with a real country calling
 * code and has a plausible length. Numbers typed without a "+" are read as local numbers of `country`.
 * Nigeria (+234) and the NANP countries (+1) get their stricter length rules.
 */
export function normalizeIntlPhone(raw: unknown, country?: string): PhoneResult {
  if (typeof raw !== "string") return { ok: false, error: PHONE_HINT };
  const t = raw.replace(/[\s\-().]/g, "");
  let digits: string;

  if (/^\+\d+$/.test(t)) digits = t.slice(1);
  else if (/^00\d+$/.test(t)) digits = t.slice(2);
  else if (/^\d+$/.test(t)) {
    const dial = country ? COUNTRY_DIAL[country] : undefined;
    if (!dial) return { ok: false, error: "Choose your country first, or start the number with + and its country code." };
    if (dial === "234" && /^234[789]\d{9}$/.test(t)) digits = t; // already international, just without the +
    else if (dial === "1" && /^1[2-9]\d{9}$/.test(t)) digits = t;
    else digits = dial + t.replace(/^0+/, "");
  } else return { ok: false, error: PHONE_HINT };

  if (!/^\d{8,15}$/.test(digits)) return { ok: false, error: "That number is too short or too long for an international number." };

  const code = [digits.slice(0, 1), digits.slice(0, 2), digits.slice(0, 3)].find((c) => CALLING_CODES.has(c));
  if (!code) return { ok: false, error: "That country code is not valid. Start with + and a real country code." };

  if (code === "234" && !/^234[789]\d{9}$/.test(digits)) return { ok: false, error: "Enter a valid Nigerian mobile number, e.g. 0801 234 5678." };
  if (code === "1" && !/^1[2-9]\d{9}$/.test(digits)) return { ok: false, error: "US, Canadian and Caribbean numbers have 10 digits after +1." };
  return { ok: true, value: `+${digits}` };
}

/** Digits for a wa.me link. */
export const whatsappLink = (phone: string) => `https://wa.me/${phone.replace(/\D/g, "")}`;

export const maskPhone = (p: string) => `${p.slice(0, 4)}•••••${p.slice(-3)}`;
export const maskEmail = (e: string) => {
  const [local, domain] = e.split("@");
  return `${local.slice(0, 1)}•••@${domain}`;
};

// ---------------------------------------------------------------- the other fields

/** Collapses whitespace and rejects control characters. */
const plain = (raw: unknown, min: number, max: number): string | null => {
  if (typeof raw !== "string") return null;
  if (/[\u0000-\u001f\u007f]/.test(raw)) return null;
  const s = raw.replace(/\s+/g, " ").trim();
  return s.length >= min && s.length <= max ? s : null;
};

/** Free text that may span lines (notes); control characters other than newlines are rejected. */
const multiline = (raw: unknown, max: number): string | null | undefined => {
  if (raw === undefined || raw === null || raw === "") return null;
  if (typeof raw !== "string") return undefined;
  if (/[\u0000-\u0009\u000b-\u001f\u007f]/.test(raw)) return undefined;
  const s = raw.replace(/\r\n/g, "\n").trim();
  return s.length <= max ? s || null : undefined;
};

/**
 * Validates and normalises a lead form. `requireHeard` is for the public form (everyone must say how they heard of
 * us); a member recommending a prospect does not have to.
 */
export function parseLeadFields(input: Record<string, unknown>, opts: { requireHeard?: boolean } = {}): LeadParse {
  const fullName = cleanName(input.fullName);
  if (!fullName || !fullName.includes(" ")) return fail("fullName", "Enter the full name (first and last name).");

  const country = typeof input.country === "string" ? input.country.toUpperCase() : "";
  if (!COUNTRY_CODES.includes(country)) return fail("country", "Choose a country.");

  const stateCity = plain(input.stateCity, 2, 120);
  if (!stateCity) return fail("stateCity", "Enter the state or city.");

  const phone = normalizeIntlPhone(input.phone, country);
  if (!phone.ok) return fail("phone", phone.error);

  const email = normalizeEmail(input.email);
  if (!email) return fail("email", "Enter a valid email address.");

  const ageBracket = (AGE_BRACKETS as readonly string[]).includes(String(input.ageBracket)) ? (input.ageBracket as AgeBracket) : null;
  if (!ageBracket) return fail("ageBracket", "Choose an age bracket.");

  let heardFrom: HeardFrom | null = null;
  if (input.heardFrom !== undefined && input.heardFrom !== null && input.heardFrom !== "") {
    const hit = HEARD_FROM.find((h) => h.key === input.heardFrom);
    if (!hit) return fail("heardFrom", "Choose how you heard about us.");
    heardFrom = hit.key;
  } else if (opts.requireHeard) return fail("heardFrom", "Tell us how you heard about us.");

  let howTheyKnow: string | null = null;
  if (input.howTheyKnow !== undefined && input.howTheyKnow !== null && input.howTheyKnow !== "") {
    howTheyKnow = plain(input.howTheyKnow, 2, 200);
    if (!howTheyKnow) return fail("howTheyKnow", "Keep this under 200 characters.");
  }
  const notes = multiline(input.notes, 1000);
  if (notes === undefined) return fail("notes", "Keep the notes under 1,000 characters, plain text.");

  return { ok: true, value: { fullName, phone: phone.value, email, country, stateCity, ageBracket, heardFrom, howTheyKnow, notes } };
}

// ---------------------------------------------------------------- referral code and channel

export type RefCode = { kind: "none" } | { kind: "address"; address: string } | { kind: "license"; id: number } | { kind: "invalid" };

/** The "referred by" code: a wallet address, or a license number (with or without #). Blank means none. */
export function parseRefCode(raw: unknown): RefCode {
  if (raw === undefined || raw === null) return { kind: "none" };
  if (typeof raw !== "string") return { kind: "invalid" };
  const t = raw.trim();
  if (!t) return { kind: "none" };
  if (/^0x[0-9a-fA-F]{40}$/.test(t)) return { kind: "address", address: t.toLowerCase() };
  const m = /^#?(\d{1,9})$/.exec(t);
  if (m && Number(m[1]) > 0) return { kind: "license", id: Number(m[1]) };
  return { kind: "invalid" };
}

/** A channel tag from ?src= . Lower case letters, digits, "_" and "-", up to 24 characters; anything else is dropped. */
export function normalizeSrc(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const s = raw.trim().toLowerCase();
  return /^[a-z0-9_-]{1,24}$/.test(s) ? s : null;
}

// ---------------------------------------------------------------- signed messages

export const LEAD_ACTIONS = {
  profile: "profile-sync",
  link: "link-profile",
  prospect: "submit-prospect",
  mine: "read-my-leads",
} as const;

/** Signatures are only good for this long (same window as the festival contact form). */
export const LEAD_MAX_AGE_MS = 5 * 60 * 1000;
export const LEAD_MAX_SKEW_MS = 30 * 1000;

export async function sha256Hex(text: string): Promise<string> {
  const buf = await globalThis.crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

const canonicalJson = (obj: Record<string, string | null>) =>
  JSON.stringify(Object.fromEntries(Object.entries(obj).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))));

/** Every field of a form as strings, ready to be covered by the message's digest. */
export const signableFields = (v: LeadFields): Record<string, string | null> => ({ ...v });

/**
 * The exact text the wallet signs. It shows the name, phone and email in plain words and covers every other field
 * through a digest, so what is saved is always exactly what was signed. Built from already-normalised values on both
 * the browser and the server.
 */
export async function leadMessage(action: string, wallet: string, issuedAt: number, fields?: Record<string, string | null>): Promise<string> {
  const lines = [`RicoMatrix profile (${action})`, `Wallet: ${wallet.toLowerCase()}`];
  if (fields) {
    if (fields.fullName) lines.push(`Name: ${fields.fullName}`);
    if (fields.phone) lines.push(`Phone: ${fields.phone}`);
    if (fields.email) lines.push(`Email: ${fields.email}`);
    lines.push(`Details digest: ${await sha256Hex(canonicalJson(fields))}`);
  }
  lines.push(`Issued: ${issuedAt}`);
  return lines.join("\n");
}

// ---------------------------------------------------------------- shapes shared with the API

export type LeadMe = {
  ok: true;
  /** This browser has submitted the form (it holds the signed cookie). */
  hasLead: boolean;
  /** The lead is already linked to a wallet. */
  linked: boolean;
  /** The wallet this browser's profile is linked to (the owner of the cookie may see it), so the app can tell them when they connect a different one. */
  linkedWallet: string | null;
  /** This browser's own lead id. It grants nothing by itself: the wallet must sign it and the cookie must match. */
  leadId: string | null;
  /** The referrer held for this lead while the 30-day lock runs (a wallet), so registration credits them. */
  lockedReferrer: string | null;
};

export type WalletProfileStatus = { ok: true; linked: boolean; hasLead: boolean };

export type MemberLead = {
  id: string;
  name: string;
  phoneMasked: string;
  emailMasked: string;
  country: string;
  status: string;
  quality: string;
  origin: string;
  src: string | null;
  createdAt: string;
  convertedAt: string | null;
  highestPackage: number | null;
  lockedUntil: string | null;
};
