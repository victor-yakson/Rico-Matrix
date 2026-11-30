import { NextRequest, NextResponse } from "next/server";
import { normalizeSrc, parseLeadFields, parseRefCode } from "@/lib/leads";
import { fail, failFrom, ipOf, NO_STORE, readBody } from "@/lib/leadsApi";
import { captureLead, LEAD_COOKIE, leadCookieOptions, lockedReferrerOf, resolveReferrer, signLeadCookie, throttled } from "@/lib/leadsServer";

export const dynamic = "force-dynamic";

// The limit is per IP and generous on purpose: a seminar room shares one Wi-Fi network, and every attendee must be
// able to register. Duplicates are stopped by the database (unique phone and email), not by this throttle.
// Flow A: the public quick-profile form, shown before anyone can connect a wallet. Saves the lead, tells the assigned
// closer, and hands the browser a signed cookie so the wallet button opens from now on.
export async function POST(req: NextRequest) {
  if (throttled(`lead:${ipOf(req)}`, 60, 10 * 60 * 1000)) return fail("Too many attempts. Please try again in a few minutes.", 429);
  const body = await readBody(req);
  if (!body) return fail("Invalid request.", 400);

  // Hidden field that real people never fill in: pretend it worked.
  if (typeof body.website === "string" && body.website.trim()) return NextResponse.json({ ok: true }, { headers: NO_STORE });

  if (body.consent !== true) return fail("Please tick the box to agree before continuing.", 400, "consent");

  const parsed = parseLeadFields(body, { requireHeard: true });
  if (!parsed.ok) return fail(parsed.error, 400, parsed.field);

  try {
    const code = parseRefCode(body.ref);
    if (code.kind === "invalid") return fail("Enter a wallet address or a license number, or leave this blank.", 400, "ref");
    const ref = await resolveReferrer(code);
    if (code.kind !== "none" && !ref) return fail("We could not find a RicoMatrix member with that code. Check it, or leave it blank.", 400, "ref");

    const result = await captureLead({ fields: parsed.value, src: normalizeSrc(body.src) ?? "direct", ref, origin: "gate" });

    const res = NextResponse.json(
      {
        ok: true,
        created: result.created,
        duplicate: result.duplicate,
        referrerKept: result.referrerKept,
        lockedReferrer: lockedReferrerOf(result.lead),
      },
      { headers: NO_STORE },
    );
    res.cookies.set(LEAD_COOKIE, signLeadCookie(result.lead.id), leadCookieOptions);
    return res;
  } catch (e) {
    return failFrom(e, "lead capture");
  }
}
