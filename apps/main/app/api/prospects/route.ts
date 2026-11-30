import { NextRequest, NextResponse } from "next/server";
import { LEAD_ACTIONS, leadMessage, normalizeSrc, parseLeadFields, signableFields } from "@/lib/leads";
import { fail, failFrom, ipOf, NO_STORE, readBody } from "@/lib/leadsApi";
import { captureLead, licenseIdOf, prospectQuota, throttled, verifyWalletMessage } from "@/lib/leadsServer";

export const dynamic = "force-dynamic";

// Flow B: a member recommends a warm prospect for the closing team. The member signs, is checked against the hub, and is
// attached as the prospect's referrer for 30 days. When the prospect registers, the registration screen uses that
// referrer, so the on-chain sponsor (and the Festival Promo count) goes to this member.
export async function POST(req: NextRequest) {
  if (throttled(`prospect:${ipOf(req)}`, 60, 10 * 60 * 1000)) return fail("Too many attempts. Please try again in a few minutes.", 429);
  const body = await readBody(req);
  if (!body) return fail("Invalid request.", 400);
  if (body.consent !== true) return fail("Please confirm you have this person's permission to share their details.", 400, "consent");

  const parsed = parseLeadFields(body);
  if (!parsed.ok) return fail(parsed.error, 400, parsed.field);

  const message = await leadMessage(LEAD_ACTIONS.prospect, String(body.wallet ?? ""), Number(body.issuedAt), signableFields(parsed.value));
  const sig = await verifyWalletMessage({ wallet: body.wallet, message, signature: body.signature, issuedAt: body.issuedAt });
  if (!sig.ok) return fail(sig.error, sig.status);

  try {
    const licenseId = await licenseIdOf(sig.wallet);
    if (licenseId === 0) return fail("Only registered members can submit prospects.", 403);
    if (!(await prospectQuota(sig.wallet))) return fail("You have reached today's limit of prospects. Try again tomorrow.", 429);

    const result = await captureLead({
      fields: parsed.value,
      src: normalizeSrc(body.src) ?? "member",
      ref: { wallet: sig.wallet, licenseId },
      origin: "member",
      submittedBy: sig.wallet,
    });
    return NextResponse.json(
      {
        ok: true,
        created: result.created,
        duplicate: result.duplicate,
        // Does this member hold the referral credit now?
        held: result.lead.referrer_wallet === sig.wallet,
        lockedUntil: result.lead.referrer_wallet === sig.wallet ? result.lead.referrer_locked_until : null,
      },
      { headers: NO_STORE },
    );
  } catch (e) {
    return failFrom(e, "prospect submit");
  }
}
