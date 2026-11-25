import "server-only";

import { recoverMessageAddress, type Hex } from "viem";
import { getSupabaseAdmin } from "./supabase-admin";
import { CONTACT_MAX_AGE_MS, CONTACT_MAX_SKEW_MS, contactMessage, isWallet, type ContactInput } from "./festivalContact";

export type ContactRow = { wallet: string; full_name: string; phone: string; email: string; signed_at: number; created_at: string; updated_at: string };

export type SigCheck = { ok: true; wallet: string } | { ok: false; status: 400 | 401; error: string };

/**
 * Checks that `wallet` itself signed the message for this action (and these details), recently. The message is rebuilt
 * here from the already-validated values, so the signature only ever covers exactly what the server saves.
 */
export async function verifyWalletSignature(input: {
  action: string;
  wallet: unknown;
  issuedAt: unknown;
  signature: unknown;
  contact?: ContactInput;
  now?: number;
}): Promise<SigCheck> {
  const { action, wallet, issuedAt, signature, contact, now = Date.now() } = input;
  if (!isWallet(wallet)) return { ok: false, status: 400, error: "That is not a valid wallet address." };
  if (typeof issuedAt !== "number" || !Number.isFinite(issuedAt) || typeof signature !== "string" || !/^0x[0-9a-fA-F]+$/.test(signature)) {
    return { ok: false, status: 401, error: "Sign with your wallet to continue." };
  }
  const age = now - issuedAt;
  if (age > CONTACT_MAX_AGE_MS || age < -CONTACT_MAX_SKEW_MS) return { ok: false, status: 401, error: "That signature has expired. Sign again." };
  try {
    const signer = await recoverMessageAddress({ message: contactMessage(action, wallet, issuedAt, contact), signature: signature as Hex });
    if (signer.toLowerCase() !== wallet.toLowerCase()) return { ok: false, status: 401, error: "That signature does not match this wallet." };
    return { ok: true, wallet: wallet.toLowerCase() };
  } catch {
    return { ok: false, status: 401, error: "The signature could not be verified." };
  }
}

// ---------------------------------------------------------------- storage

const TABLE = "festival_contacts";

export async function hasContact(wallet: string): Promise<{ saved: boolean; updatedAt: string | null }> {
  const { data, error } = await getSupabaseAdmin().from(TABLE).select("updated_at").eq("wallet", wallet.toLowerCase()).maybeSingle();
  if (error) throw error;
  const row = data as { updated_at: string } | null;
  return { saved: Boolean(row), updatedAt: row?.updated_at ?? null };
}

/**
 * Saves (or replaces) a wallet's details. A message signed earlier than what is already saved is refused, so replaying
 * an old signature can never roll a newer save back. Returns false in that case.
 */
export async function saveContact(wallet: string, c: ContactInput, signedAt: number): Promise<boolean> {
  const db = getSupabaseAdmin();
  const w = wallet.toLowerCase();
  const values = { full_name: c.name, phone: c.phone, email: c.email, signed_at: signedAt, updated_at: new Date().toISOString() };

  // Replace only when this message is newer than the saved one.
  const upd = await db.from(TABLE).update(values).eq("wallet", w).lt("signed_at", signedAt).select("wallet");
  if (upd.error) throw upd.error;
  if ((upd.data ?? []).length > 0) return true;

  const existing = await db.from(TABLE).select("signed_at").eq("wallet", w).maybeSingle();
  if (existing.error) throw existing.error;
  if (existing.data) return false; // there is a row, and it is as new as (or newer than) this message

  const ins = await db.from(TABLE).insert({ wallet: w, ...values });
  if (!ins.error) return true;
  if (ins.error.code !== "23505") throw ins.error;
  return false; // someone saved the same wallet a moment ago
}

/** Deletes a wallet's details, unless a newer save exists than the message that asked for it. */
export async function deleteContact(wallet: string, signedAt: number): Promise<boolean> {
  const { data, error } = await getSupabaseAdmin().from(TABLE).delete().eq("wallet", wallet.toLowerCase()).lt("signed_at", signedAt).select("wallet");
  if (error) throw error;
  return (data ?? []).length > 0;
}

/** Every saved contact, for the admin winners list. */
export async function allContacts(): Promise<ContactRow[]> {
  const db = getSupabaseAdmin();
  const rows: ContactRow[] = [];
  for (let from = 0; from < 20000; from += 1000) {
    const { data, error } = await db.from(TABLE).select("wallet, full_name, phone, email, signed_at, created_at, updated_at").order("created_at", { ascending: true }).range(from, from + 999);
    if (error) throw error;
    const page = (data ?? []) as ContactRow[];
    rows.push(...page);
    if (page.length < 1000) break;
  }
  return rows;
}
