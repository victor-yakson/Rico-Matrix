import { NextRequest, NextResponse } from "next/server";
import type { LeadMe } from "@/lib/leads";
import { failFrom, NO_STORE } from "@/lib/leadsApi";
import { getLead, LEAD_COOKIE, lockedReferrerOf, readLeadCookie } from "@/lib/leadsServer";

export const dynamic = "force-dynamic";

// Has this browser filled in the quick profile? Also returns the referrer that holds the 30-day lock, so registration
// credits them on-chain instead of whoever's link was opened last.
export async function GET(req: NextRequest) {
  const id = readLeadCookie(req.cookies.get(LEAD_COOKIE)?.value);
  if (!id) return NextResponse.json({ ok: true, hasLead: false, linked: false, linkedWallet: null, leadId: null, lockedReferrer: null } satisfies LeadMe, { headers: NO_STORE });
  try {
    const lead = await getLead(id);
    const res = NextResponse.json(
      { ok: true, hasLead: Boolean(lead), linked: Boolean(lead?.wallet), linkedWallet: lead?.wallet ?? null, leadId: lead?.id ?? null, lockedReferrer: lockedReferrerOf(lead) } satisfies LeadMe,
      { headers: NO_STORE },
    );
    if (!lead) res.cookies.delete(LEAD_COOKIE); // the record is gone: stop vouching for it
    return res;
  } catch (e) {
    return failFrom(e, "lead status");
  }
}
