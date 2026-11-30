import { recoverMessageAddress, type Hex } from "viem";
import { FRANCHISE_ADMIN_ADDRESS } from "@rico-matrix/contracts";

// Admin-only server routes. The /admin page hides itself client-side, which protects nothing on its own, so every
// route that returns private data asks the admin wallet to sign a short-lived message and checks the signer here.

/** Action names the admin wallet signs for. */
export const ACTION_READ_REGISTRATIONS = "read-event-registrations";
export const ACTION_READ_FESTIVAL_WINNERS = "read-festival-winners";
/** One signature covers reading and updating the lead pipeline for a few minutes. */
export const ACTION_LEADS_ADMIN = "leads-admin";

const MAX_AGE_MS = 5 * 60 * 1000;
const MAX_SKEW_MS = 30 * 1000;

/** The exact text the admin wallet signs. The server rebuilds it from the action and time, never from client input. */
export const adminMessage = (action: string, issuedAt: number) => `RicoMatrix admin request\nAction: ${action}\nIssued: ${issuedAt}`;

export type AdminCheck = { ok: true } | { ok: false; status: 401 | 403; error: string };

export async function verifyAdminRequest(input: {
  action: string;
  issuedAt: unknown;
  signature: unknown;
  now?: number;
  admin?: string;
}): Promise<AdminCheck> {
  const { action, issuedAt, signature, now = Date.now(), admin = FRANCHISE_ADMIN_ADDRESS } = input;
  if (typeof issuedAt !== "number" || !Number.isFinite(issuedAt) || typeof signature !== "string" || !/^0x[0-9a-fA-F]+$/.test(signature)) {
    return { ok: false, status: 401, error: "Sign in with the admin wallet." };
  }
  const age = now - issuedAt;
  if (age > MAX_AGE_MS || age < -MAX_SKEW_MS) {
    return { ok: false, status: 401, error: "That signature has expired. Sign again." };
  }
  try {
    const signer = await recoverMessageAddress({ message: adminMessage(action, issuedAt), signature: signature as Hex });
    if (signer.toLowerCase() !== admin.toLowerCase()) return { ok: false, status: 403, error: "This wallet is not the admin." };
    return { ok: true };
  } catch {
    return { ok: false, status: 401, error: "The signature could not be verified." };
  }
}
