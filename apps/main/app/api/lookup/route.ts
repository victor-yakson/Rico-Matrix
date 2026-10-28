import { NextRequest, NextResponse } from "next/server";
import { isAddress, getAddress } from "viem";
import { getReferralIndex, hub, lookupClient, readAccount, type LicenseTuple } from "../../../lib/lookup";

export const dynamic = "force-dynamic";

// Public read-only lookup of any franchise license: summary, royalty, RICO, team and direct referrals.
export async function GET(req: NextRequest) {
  const raw = req.nextUrl.searchParams.get("address")?.trim() ?? "";
  if (!isAddress(raw)) {
    return NextResponse.json({ ok: false, error: "Enter a valid wallet address (0x…)." }, { status: 400 });
  }
  const address = getAddress(raw);

  try {
    const [account, index] = await Promise.all([readAccount(address), getReferralIndex()]);
    if (!account) {
      return NextResponse.json({ ok: true, registered: false, address });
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
