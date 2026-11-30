import { NextRequest, NextResponse } from "next/server";
import { LEAD_ACTIONS, leadMessage, normalizeSrc, parseLeadFields, signableFields, type WalletProfileStatus } from "@/lib/leads";
import { fail, failFrom, ipOf, NO_STORE, readBody } from "@/lib/leadsApi";
import { getLeadByWallet, LEAD_COOKIE, leadCookieOptions, readLeadCookie, signLeadCookie, syncProfile, throttled, verifyWalletMessage } from "@/lib/leadsServer";

export const dynamic = "force-dynamic";

const ADDRESS = /^0x[0-9a-fA-F]{40}$/;

// Does this wallet have a profile? Only a yes or no: nobody can read anyone's details through this.
export async function GET(req: NextRequest) {
  const wallet = req.nextUrl.searchParams.get("wallet")?.trim();
  if (!wallet || !ADDRESS.test(wallet)) return fail("That is not a valid wallet address.", 400);
  if (throttled(`pstatus:${ipOf(req)}`, 300, 10 * 60 * 1000)) return fail("Too many requests.", 429);
  try {
    const lead = await getLeadByWallet(wallet);
    return NextResponse.json({ ok: true, linked: Boolean(lead), hasLead: Boolean(readLeadCookie(req.cookies.get(LEAD_COOKIE)?.value)) } satisfies WalletProfileStatus, { headers: NO_STORE });
  } catch (e) {
    return failFrom(e, "profile status");
  }
}

// Flow C ("Verify & Unlock"): a wallet holder saves, or updates, their own profile after signing a message showing it.
export async function POST(req: NextRequest) {
  if (throttled(`profile:${ipOf(req)}`, 60, 10 * 60 * 1000)) return fail("Too many attempts. Please try again in a few minutes.", 429);
  const body = await readBody(req);
  if (!body) return fail("Invalid request.", 400);
  if (body.consent !== true) return fail("Please tick the box to agree before continuing.", 400, "consent");

  const parsed = parseLeadFields(body);
  if (!parsed.ok) return fail(parsed.error, 400, parsed.field);

  const message = await leadMessage(LEAD_ACTIONS.profile, String(body.wallet ?? ""), Number(body.issuedAt), signableFields(parsed.value));
  const sig = await verifyWalletMessage({ wallet: body.wallet, message, signature: body.signature, issuedAt: body.issuedAt });
  if (!sig.ok) return fail(sig.error, sig.status);

  try {
    const { lead, created } = await syncProfile(sig.wallet, parsed.value, normalizeSrc(body.src), body.issuedAt as number);
    const res = NextResponse.json({ ok: true, created, registered: Boolean(lead.license_id) }, { headers: NO_STORE });
    // The wallet just proved it owns this profile, so this browser is now a known one: reconnecting later must not show the sign-up form again.
    res.cookies.set(LEAD_COOKIE, signLeadCookie(lead.id), leadCookieOptions);
    return res;
  } catch (e) {
    return failFrom(e, "profile sync");
  }
}
