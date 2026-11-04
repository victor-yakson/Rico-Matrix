import { NextResponse } from "next/server";
import { parseAbiItem, type Address } from "viem";
import { hub, lookupClient } from "../../../lib/lookup";

export const dynamic = "force-dynamic";

// Recent registrations and package purchases on the v2.2 hub, for the landing page's live feed.
const REGISTERED = parseAbiItem(
  "event ComputerLicenseRegistered(address indexed licenseHolder, address indexed referrerLicense, uint256 indexed licenseId, uint256 referrerId)",
);
const PURCHASED = parseAbiItem(
  "event SoftwarePackagePurchased(address indexed licenseHolder, uint8 track, uint8 startTier, uint8 endTier, uint256 totalUSD)",
);

export type ActivityItem = {
  kind: "register" | "purchase";
  address: string;
  track?: number;
  fromPackage?: number;
  toPackage?: number;
  usd: string;
  timestamp: number;
  tx: string;
};

type Snapshot = { members: number; items: ActivityItem[]; builtAt: number };
let cache: Snapshot | null = null;
let building: Promise<Snapshot> | null = null;
const TTL_MS = 20_000;
const WANT = 12;
const WINDOW = BigInt(40_000); // ~5 hours of BSC blocks per log query
const MAX_WINDOWS = 12;

async function build(): Promise<Snapshot> {
  const [head, lastId] = await Promise.all([
    lookupClient.getBlockNumber(),
    lookupClient.readContract({ ...hub, functionName: "lastLicenseId" }) as Promise<bigint>,
  ]);

  const found: { item: Omit<ActivityItem, "timestamp">; block: bigint }[] = [];
  let to = head;
  for (let i = 0; i < MAX_WINDOWS && found.length < WANT; i++) {
    const from = to > WINDOW ? to - WINDOW + BigInt(1) : BigInt(0);
    const [regs, buys] = await Promise.all([
      lookupClient.getLogs({ address: hub.address, event: REGISTERED, fromBlock: from, toBlock: to }),
      lookupClient.getLogs({ address: hub.address, event: PURCHASED, fromBlock: from, toBlock: to }),
    ]);
    const batch = [
      ...regs.map((l) => ({
        sort: [l.blockNumber, l.logIndex] as const,
        item: { kind: "register" as const, address: l.args.licenseHolder as Address, usd: "5", tx: l.transactionHash },
      })),
      ...buys.map((l) => ({
        sort: [l.blockNumber, l.logIndex] as const,
        item: {
          kind: "purchase" as const,
          address: l.args.licenseHolder as Address,
          track: Number(l.args.track),
          fromPackage: Number(l.args.startTier),
          toPackage: Number(l.args.endTier),
          usd: (Number(l.args.totalUSD ?? BigInt(0)) / 1e18).toString(),
          tx: l.transactionHash,
        },
      })),
    ].sort((a, b) => (a.sort[0] === b.sort[0] ? b.sort[1] - a.sort[1] : a.sort[0] > b.sort[0] ? -1 : 1));
    for (const { sort, item } of batch) {
      if (found.length >= WANT) break;
      found.push({ item, block: sort[0] });
    }
    if (from === BigInt(0)) break;
    to = from - BigInt(1);
  }

  const blocks = [...new Set(found.map((f) => f.block))];
  const times = new Map<bigint, number>();
  await Promise.all(
    blocks.map(async (n) => {
      const b = await lookupClient.getBlock({ blockNumber: n });
      times.set(n, Number(b.timestamp));
    }),
  );
  const items = found.map(({ item, block }) => ({ ...item, timestamp: times.get(block) ?? 0 }));

  return { members: Math.max(0, Number(lastId) - 1), items, builtAt: Date.now() };
}

export async function GET() {
  try {
    if (!cache || Date.now() - cache.builtAt > TTL_MS) {
      building ??= build()
        .then((s) => (cache = s))
        .finally(() => {
          building = null;
        });
      if (!cache) await building;
    }
    return NextResponse.json(cache, { headers: { "Cache-Control": "public, max-age=15, s-maxage=20" } });
  } catch {
    return NextResponse.json({ members: 0, items: [], builtAt: Date.now() }, { status: 502 });
  }
}
