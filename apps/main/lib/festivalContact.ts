// Winner contact details for the Festival Promo: shared by the form (browser) and the API (server).
//
// A visitor saves a name, phone number and email against their wallet so the team can reach them about prizes,
// including physical ones. The wallet signs a short message showing exactly what is being saved, so nobody can
// save details against someone else's wallet. Nothing here touches the contract; the details live in Supabase.

export const CONTACT_ACTION_SAVE = "save";
export const CONTACT_ACTION_DELETE = "delete";

/** A signature is only good for this long. */
export const CONTACT_MAX_AGE_MS = 5 * 60 * 1000;
export const CONTACT_MAX_SKEW_MS = 30 * 1000;

export type ContactInput = { name: string; phone: string; email: string };
export type ContactResult = { ok: true; value: ContactInput } | { ok: false; error: string };

const ADDRESS = /^0x[0-9a-fA-F]{40}$/;
export const isWallet = (v: unknown): v is string => typeof v === "string" && ADDRESS.test(v);

/** Collapses whitespace and rejects control characters; 2 to 80 characters with at least one letter. */
export function cleanName(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  if (/[\u0000-\u001f\u007f]/.test(raw)) return null;
  const name = raw.replace(/\s+/g, " ").trim();
  if (name.length < 2 || name.length > 80) return null;
  return /\p{L}/u.test(name) ? name : null;
}

/**
 * Returns the number in international form (+2348012345678) or null. Nigerian numbers may be written 0801…,
 * 234801… or +234801…; any other country needs its + or 00 prefix.
 */
export function normalizePhone(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const t = raw.replace(/[\s\-().]/g, "");
  if (/^0[789][01]\d{8}$/.test(t)) return `+234${t.slice(1)}`;
  if (/^234[789][01]\d{8}$/.test(t)) return `+${t}`;
  if (/^\+\d{8,15}$/.test(t)) return t;
  if (/^00\d{8,15}$/.test(t)) return `+${t.slice(2)}`;
  return null;
}

/** Lower-cased email, or null. Deliberately simple: the team will see if it bounces. */
export function normalizeEmail(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const email = raw.trim().toLowerCase();
  if (email.length > 254) return null;
  const m = /^([^\s@]{1,64})@([^\s@]+\.[^\s@]{2,})$/.exec(email);
  return m ? email : null;
}

export function parseContact(input: { name?: unknown; phone?: unknown; email?: unknown }): ContactResult {
  const name = cleanName(input.name);
  if (!name) return { ok: false, error: "Enter your name (2 to 80 letters)." };
  const phone = normalizePhone(input.phone);
  if (!phone) return { ok: false, error: "Enter a phone number with its country code, e.g. 08012345678 or +14155550123." };
  const email = normalizeEmail(input.email);
  if (!email) return { ok: false, error: "Enter a valid email address." };
  return { ok: true, value: { name, phone, email } };
}

/** The exact text the wallet signs. Built from already-normalised values on both sides. */
export function contactMessage(action: string, wallet: string, issuedAt: number, contact?: ContactInput): string {
  const lines = [`RicoMatrix festival contact (${action})`, `Wallet: ${wallet.toLowerCase()}`];
  if (contact) lines.push(`Name: ${contact.name}`, `Phone: ${contact.phone}`, `Email: ${contact.email}`);
  lines.push(`Issued: ${issuedAt}`);
  return lines.join("\n");
}

/** For showing what was saved without echoing it all back: "Jo… · +234•••••5678 · j•••@gmail.com". */
export function maskContact(c: ContactInput): ContactInput {
  const [local, domain] = c.email.split("@");
  return {
    name: c.name.length > 2 ? `${c.name.slice(0, 2)}…` : c.name,
    phone: `${c.phone.slice(0, 4)}•••••${c.phone.slice(-4)}`,
    email: `${local.slice(0, 1)}•••@${domain}`,
  };
}
