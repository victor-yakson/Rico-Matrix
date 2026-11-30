"use client";

import { isAddress } from "viem";
import { normalizeSrc, type LeadMe } from "./leads";

// Browser helpers for the lead forms: remembering ?ref= and ?src=, and calling the lead API.

export const LEAD_REF_KEY = "rico_lead_ref";
export const LEAD_SRC_KEY = "rico_lead_src";
// ReferralCapture saves referral wallet addresses here; it is read as a fallback.
const REFERRAL_KEY = "quantumatrix_referral_address";

const read = (k: string) => {
  try {
    return window.localStorage.getItem(k);
  } catch {
    return null;
  }
};
const write = (k: string, v: string) => {
  try {
    window.localStorage.setItem(k, v);
  } catch {
    // storage can be blocked; the form then just starts without the saved value
  }
};

/**
 * Reads ?ref= (a wallet or a license number) and ?src= (the channel) from the address bar and remembers them, so a
 * visitor who browses around before signing up still carries their referrer and channel.
 */
export function captureLeadParams(): { ref: string; src: string } {
  const url = new URL(window.location.href);
  const urlRef = url.searchParams.get("ref")?.trim() ?? "";
  const urlSrc = normalizeSrc(url.searchParams.get("src")) ?? "";
  if (urlRef && (isAddress(urlRef) || /^#?\d{1,9}$/.test(urlRef))) write(LEAD_REF_KEY, urlRef);
  if (urlSrc) write(LEAD_SRC_KEY, urlSrc);
  const ref = urlRef && (isAddress(urlRef) || /^#?\d{1,9}$/.test(urlRef)) ? urlRef : (read(LEAD_REF_KEY) ?? read(REFERRAL_KEY) ?? "");
  return { ref, src: urlSrc || read(LEAD_SRC_KEY) || "" };
}

export type ApiOk<T> = { ok: true; data: T };
export type ApiFail = { ok: false; error: string; field?: string; status: number };

export async function postJson<T = Record<string, unknown>>(url: string, body: unknown): Promise<ApiOk<T> | ApiFail> {
  try {
    const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), credentials: "same-origin" });
    const json = (await res.json().catch(() => null)) as (T & { ok?: boolean; error?: string; field?: string }) | null;
    if (!res.ok || !json || json.ok === false) return { ok: false, error: json?.error ?? "The request failed.", field: json?.field, status: res.status };
    return { ok: true, data: json };
  } catch {
    return { ok: false, error: "Could not reach the server. Check your connection and try again.", status: 0 };
  }
}

export async function getJson<T>(url: string): Promise<T | null> {
  try {
    const res = await fetch(url, { credentials: "same-origin", cache: "no-store" });
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  }
}

export const fetchLeadMe = () => getJson<LeadMe>("/api/leads/me");

export const walletErrorMessage = (e: unknown) => {
  const err = e as { shortMessage?: string; message?: string; name?: string };
  if (/reject|denied|cancel/i.test(`${err.name} ${err.shortMessage} ${err.message}`)) return "You declined the signature. It is free and only proves the wallet is yours.";
  return (err.shortMessage ?? err.message ?? "Could not sign.").split("\n")[0];
};
