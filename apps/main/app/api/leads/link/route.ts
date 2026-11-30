import { NextRequest, NextResponse } from "next/server";
import { LEAD_ACTIONS, leadMessage } from "@/lib/leads";
import { fail, failFrom, ipOf, NO_STORE, readBody } from "@/lib/leadsApi";
import { LEAD_COOKIE, linkWallet, readLeadCookie, throttled, verifyWalletMessage } from "@/lib/leadsServer";

export const dynamic = "force-dynamic";

// After the wallet connects: the wallet signs once to claim the profile this browser filled in. The signature is what
// stops anyone attaching a profile to a wallet they do not control.
export async function POST(req: NextRequest) {
  if (throttled(`link:${ipOf(req)}`, 60, 10 * 60 * 1000)) return fail("Too many attempts. Please try again in a few minutes.", 429);
  const body = await readBody(req);
  if (!body) return fail("Invalid request.", 400);

  const leadId = readLeadCookie(req.cookies.get(LEAD_COOKIE)?.value);
  if (!leadId) return fail("Fill in the quick profile first.", 401);

  const message = await leadMessage(LEAD_ACTIONS.link, String(body.wallet ?? ""), Number(body.issuedAt), { leadId });
  const sig = await verifyWalletMessage({ wallet: body.wallet, message, signature: body.signature, issuedAt: body.issuedAt });
  if (!sig.ok) return fail(sig.error, sig.status);

  try {
    const lead = await linkWallet(leadId, sig.wallet, body.issuedAt as number);
    return NextResponse.json({ ok: true, registered: Boolean(lead.license_id) }, { headers: NO_STORE });
  } catch (e) {
    return failFrom(e, "wallet link");
  }
}
