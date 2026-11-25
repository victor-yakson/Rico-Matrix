import { NextRequest, NextResponse } from "next/server";
import { CONTACT_ACTION_DELETE, CONTACT_ACTION_SAVE, isWallet, maskContact, parseContact } from "@/lib/festivalContact";
import { deleteContact, hasContact, saveContact, verifyWalletSignature } from "@/lib/festivalContactServer";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };
const fail = (error: string, status: number) => NextResponse.json({ ok: false, error }, { status, headers: NO_STORE });

// Light per-instance throttle. The signature already stops anyone saving for a wallet they do not control.
const hits = new Map<string, number[]>();
const WINDOW_MS = 10 * 60 * 1000;
const MAX_PER_WINDOW = 20;
function limited(ip: string) {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 5000) hits.clear();
  return recent.length > MAX_PER_WINDOW;
}
const ipOf = (req: NextRequest) => req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";

// Whether a wallet has details on file. Only a yes or no: nobody can read anyone's details back through this.
export async function GET(req: NextRequest) {
  const wallet = req.nextUrl.searchParams.get("wallet")?.trim();
  if (!isWallet(wallet)) return fail("That is not a valid wallet address.", 400);
  try {
    return NextResponse.json({ ok: true, ...(await hasContact(wallet)) }, { headers: NO_STORE });
  } catch (error) {
    console.error("festival contact status failed", error);
    return fail("Could not check right now.", 500);
  }
}

// Save or replace the details for the wallet that signed them.
export async function POST(req: NextRequest) {
  if (limited(ipOf(req))) return fail("Too many attempts. Please try again in a few minutes.", 429);
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body !== "object") return fail("Invalid request.", 400);

  const parsed = parseContact(body);
  if (!parsed.ok) return fail(parsed.error, 400);

  const sig = await verifyWalletSignature({ action: CONTACT_ACTION_SAVE, wallet: body.wallet, issuedAt: body.issuedAt, signature: body.signature, contact: parsed.value });
  if (!sig.ok) return fail(sig.error, sig.status);

  try {
    const saved = await saveContact(sig.wallet, parsed.value, body.issuedAt as number);
    if (!saved) return fail("Newer details are already saved for this wallet. Sign again to replace them.", 409);
    return NextResponse.json({ ok: true, saved: true, masked: maskContact(parsed.value) }, { headers: NO_STORE });
  } catch (error) {
    console.error("festival contact save failed", error);
    return fail("Could not save right now. Please try again shortly.", 500);
  }
}

// Remove your details.
export async function DELETE(req: NextRequest) {
  if (limited(ipOf(req))) return fail("Too many attempts. Please try again in a few minutes.", 429);
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body !== "object") return fail("Invalid request.", 400);

  const sig = await verifyWalletSignature({ action: CONTACT_ACTION_DELETE, wallet: body.wallet, issuedAt: body.issuedAt, signature: body.signature });
  if (!sig.ok) return fail(sig.error, sig.status);

  try {
    const deleted = await deleteContact(sig.wallet, body.issuedAt as number);
    return NextResponse.json({ ok: true, deleted }, { headers: NO_STORE });
  } catch (error) {
    console.error("festival contact delete failed", error);
    return fail("Could not remove right now. Please try again shortly.", 500);
  }
}
