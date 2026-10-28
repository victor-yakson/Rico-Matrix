import { NextRequest, NextResponse } from "next/server";
import { createPublicClient, fallback, http, isAddress, getAddress, type Address } from "viem";
import { bsc } from "viem/chains";
import {
  franchiseHubContract,
  franchiseLensContract,
  franchiseCareerVaultContract,
} from "@rico-matrix/contracts";

export const dynamic = "force-dynamic";

// Public read-only lookup of any franchise license: summary, royalty, RICO, team and direct referrals.
const client = createPublicClient({
  chain: bsc,
  transport: fallback(
    [process.env.BSC_RPC_URL, process.env.NEXT_PUBLIC_BSC_RPC_URL, "https://bsc-dataseed.binance.org", "https://bsc-rpc.publicnode.com"]
      .filter((u): u is string => Boolean(u && u.trim()))
      .map((u) => http(u, { timeout: 20_000 })),
  ),
  batch: { multicall: true },
});

const hub = { address: franchiseHubContract.address, abi: franchiseHubContract.abi } as const;
const lens = { address: franchiseLensContract.address, abi: franchiseLensContract.abi } as const;
const career = { address: franchiseCareerVaultContract.address, abi: franchiseCareerVaultContract.abi } as const;

// referrer (lowercase) -> direct referrals. Rebuilt at most every 5 minutes.
type Child = { address: Address; id: number };
type ReferralIndex = { builtAt: number; lastId: number; children: Map<string, Child[]> };
let referralIndex: ReferralIndex | null = null;
let building: Promise<ReferralIndex> | null = null;
const INDEX_TTL_MS = 5 * 60 * 1000;
const CHUNK = 400;

async function buildIndex(): Promise<ReferralIndex> {
  const lastId = Number(await client.readContract({ ...hub, functionName: "lastLicenseId" }));
  const ids = Array.from({ length: lastId }, (_, i) => i + 1);
  const holders: Address[] = [];
  for (let i = 0; i < ids.length; i += CHUNK) {
    const res = await client.multicall({
      contracts: ids.slice(i, i + CHUNK).map((id) => ({ ...hub, functionName: "idToAddress", args: [BigInt(id)] }) as const),
      allowFailure: true,
    });
    res.forEach((r) => holders.push((r.status === "success" ? r.result : "0x0000000000000000000000000000000000000000") as Address));
  }
  const children = new Map<string, Child[]>();
  for (let i = 0; i < holders.length; i += CHUNK) {
    const slice = holders.slice(i, i + CHUNK);
    const res = await client.multicall({
      contracts: slice.map((a) => ({ ...hub, functionName: "licenses", args: [a] }) as const),
      allowFailure: true,
    });
    res.forEach((r, k) => {
      if (r.status !== "success") return;
      const [id, referrer] = r.result as readonly [bigint, Address, bigint];
      if (id === BigInt(0) || /^0x0{40}$/i.test(referrer)) return;
      const key = referrer.toLowerCase();
      const list = children.get(key) ?? [];
      list.push({ address: slice[k], id: Number(id) });
      children.set(key, list);
    });
  }
  return { builtAt: Date.now(), lastId, children };
}

async function getIndex(): Promise<ReferralIndex> {
  if (referralIndex && Date.now() - referralIndex.builtAt < INDEX_TTL_MS) return referralIndex;
  if (!building) {
    building = buildIndex()
      .then((idx) => {
        referralIndex = idx;
        return idx;
      })
      .finally(() => {
        building = null;
      });
  }
  // Serve a stale index while a rebuild runs, if we have one.
  return referralIndex ?? building;
}

const str = (v: unknown) => (typeof v === "bigint" ? v.toString() : String(v ?? "0"));

export async function GET(req: NextRequest) {
  const raw = req.nextUrl.searchParams.get("address")?.trim() ?? "";
  if (!isAddress(raw)) {
    return NextResponse.json({ ok: false, error: "Enter a valid wallet address (0x…)." }, { status: 400 });
  }
  const address = getAddress(raw);

  try {
    const [license, summary, dashboard, index] = await Promise.all([
      client.readContract({ ...hub, functionName: "licenses", args: [address] }) as Promise<readonly [bigint, Address, bigint]>,
      client.readContract({ ...lens, functionName: "getLicenseFullSummary", args: [address] }) as Promise<Record<string, unknown>>,
      (client.readContract({ ...career, functionName: "getCareerDashboard", args: [address] }) as Promise<Record<string, unknown>>).catch(
        () => null,
      ),
      getIndex(),
    ]);

    const id = Number(license[0]);
    if (id === 0) {
      return NextResponse.json({ ok: true, registered: false, address });
    }

    const referrals = (index.children.get(address.toLowerCase()) ?? []).sort((a, b) => a.id - b.id);
    // Partner counts for each referral, for display.
    const refLicenses = referrals.length
      ? await client.multicall({
          contracts: referrals.map((r) => ({ ...hub, functionName: "licenses", args: [r.address] }) as const),
          allowFailure: true,
        })
      : [];

    return NextResponse.json(
      {
        ok: true,
        registered: true,
        address,
        licenseId: id,
        referrer: license[1],
        partnersOnChain: Number(license[2]),
        track1Unlocked: Number(summary.track1Unlocked ?? 0),
        track2Unlocked: Number(summary.track2Unlocked ?? 0),
        track1EarnedUSD: str(summary.track1TotalEarnedUSD),
        track2EarnedUSD: str(summary.track2TotalEarnedUSD),
        track1Cycles: Number(summary.track1TotalCycles ?? 0),
        track2Cycles: Number(summary.track2TotalCycles ?? 0),
        royaltyAvailableUSD: str(summary.royaltyAvailableUSD),
        royaltyClaimedUSD: str(summary.royaltyClaimedUSD),
        royaltyShareBps: Number(summary.royaltyPercentOfPoolBps ?? 0),
        ricoTotal: str(summary.ricoShouldHave),
        ricoReceived: str(summary.ricoSent),
        ricoPending: str(summary.ricoPending),
        teamSize: dashboard ? Number(dashboard.totalFranchiseSize ?? 0) : null,
        teamVolumeUSD: dashboard ? str(dashboard.cumulativeVolumeUSD) : null,
        directLegs: dashboard ? Number(dashboard.directLegsCount ?? 0) : null,
        referrals: referrals.map((r, k) => {
          const lr = refLicenses[k];
          const partners = lr && lr.status === "success" ? Number((lr.result as readonly [bigint, Address, bigint])[2]) : 0;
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
