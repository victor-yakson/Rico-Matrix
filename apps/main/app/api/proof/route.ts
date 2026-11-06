import { NextRequest, NextResponse } from "next/server";
import {
  addressForLicenseId,
  getLastPackageAt,
  getReferralIndex,
  getTotalLicenses,
  hub,
  lookupClient,
  parseLicenseId,
  readAccount,
  type LicenseTuple,
} from "../../../lib/lookup";

export const dynamic = "force-dynamic";

// Public read-only proof lookup of any franchise license: summary, royalty, RICO, team and direct referrals.
export async function GET(req: NextRequest) {
  const idParam = req.nextUrl.searchParams.get("id");
  const id = parseLicenseId(idParam);
  if (id === null) {
    return NextResponse.json({ ok: false, error: "Enter a license ID (a number, e.g. 1234)." }, { status: 400 });
  }

  try {
    const address = await addressForLicenseId(id);
    if (!address) {
      return NextResponse.json({ ok: true, registered: false, licenseId: id, totalLicenses: await getTotalLicenses().catch(() => null) });
    }

    const [account, index, lastPackageAt] = await Promise.all([readAccount(address), getReferralIndex(), getLastPackageAt(address)]);
    if (!account) {
      return NextResponse.json({ ok: true, registered: false, licenseId: id, totalLicenses: await getTotalLicenses().catch(() => null) });
    }

    const referrals = (index.children.get(address.toLowerCase()) ?? []).sort((a, b) => a.id - b.id);
    // Partner counts for each referral, for display.
    const refLicenses = referrals.length
      ? await lookupClient.multicall({
          contracts: referrals.map((r) => ({ ...hub, functionName: "licenses", args: [r.address] }) as const),
          allowFailure: true,
        })
      : [];

    return NextResponse.json(
      {
        ok: true,
        registered: true,
        ...account,
        lastPackageAt,
        asOf: Date.now(),
        referrals: referrals.map((r, k) => {
          const lr = refLicenses[k];
          const partners = lr && lr.status === "success" ? Number((lr.result as LicenseTuple)[2]) : 0;
          return { address: r.address, licenseId: r.id, partners };
        }),
        indexBuiltAt: index.builtAt,
      },
      { headers: { "Cache-Control": "public, max-age=30" } },
    );
  } catch (error) {
    const message = error instanceof Error ? error.message.split("\n")[0] : "Lookup failed.";
    return NextResponse.json({ ok: false, error: `Could not read the chain right now: ${message}` }, { status: 502 });
  }
}
