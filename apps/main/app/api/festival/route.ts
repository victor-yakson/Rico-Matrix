import { NextRequest, NextResponse } from "next/server";
import { isAddress, type Address } from "viem";
import { addressForLicenseId, parseLicenseId } from "../../../lib/lookup";
import { getMe, getOverview } from "../../../lib/festivalServer";

export const dynamic = "force-dynamic";

// Public, read-only. Without a query it returns the promo overview (progress of every incentive, leaders, referrals
// waiting to be recorded). With ?address=0x… or ?id=123 it returns that wallet's referrals and where it stands.
export async function GET(req: NextRequest) {
  const addressParam = req.nextUrl.searchParams.get("address")?.trim();
  const idParam = req.nextUrl.searchParams.get("id");

  try {
    if (addressParam || idParam) {
      let address: Address | null = null;
      if (addressParam) {
        if (!isAddress(addressParam)) {
          return NextResponse.json({ ok: false, error: "That is not a valid wallet address." }, { status: 400 });
        }
        address = addressParam as Address;
      } else {
        const id = parseLicenseId(idParam);
        if (id === null) return NextResponse.json({ ok: false, error: "Enter a license id (a number) or a wallet address." }, { status: 400 });
        address = await addressForLicenseId(id);
        if (!address) return NextResponse.json({ ok: false, error: `No license has the id #${id}.` }, { status: 404 });
      }
      return NextResponse.json(await getMe(address), { headers: { "Cache-Control": "public, max-age=15" } });
    }

    return NextResponse.json(await getOverview(), { headers: { "Cache-Control": "public, max-age=30" } });
  } catch (error) {
    const message = error instanceof Error ? error.message.split("\n")[0] : "Lookup failed.";
    return NextResponse.json({ ok: false, error: `Could not read the chain right now: ${message}` }, { status: 502 });
  }
}
