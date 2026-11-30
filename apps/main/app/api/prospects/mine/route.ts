import { NextRequest, NextResponse } from "next/server";
import { LEAD_ACTIONS, leadMessage } from "@/lib/leads";
import { fail, failFrom, NO_STORE, readBody } from "@/lib/leadsApi";
import { leadsOfMember, verifyWalletMessage } from "@/lib/leadsServer";

export const dynamic = "force-dynamic";

// A member's own leads (the people they brought or submitted), with names and statuses but masked phone and email.
// Signed, so nobody can list another member's leads.
export async function POST(req: NextRequest) {
  const body = await readBody(req);
  if (!body) return fail("Invalid request.", 400);

  const message = await leadMessage(LEAD_ACTIONS.mine, String(body.wallet ?? ""), Number(body.issuedAt));
  const sig = await verifyWalletMessage({ wallet: body.wallet, message, signature: body.signature, issuedAt: body.issuedAt });
  if (!sig.ok) return fail(sig.error, sig.status);

  try {
    const leads = await leadsOfMember(sig.wallet);
    const converted = leads.filter((l) => l.status === "converted").length;
    return NextResponse.json({ ok: true, leads, total: leads.length, converted }, { headers: NO_STORE });
  } catch (e) {
    return failFrom(e, "my leads");
  }
}
