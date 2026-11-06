import { createPublicClient, fallback, http, pad, parseAbiItem, toEventSelector, type Address } from "viem";
import { bsc } from "viem/chains";
import {
  franchiseHubContract,
  franchiseLensContract,
  franchiseCareerVaultContract,
  FRANCHISE_CAREER_VAULT_FROM_BLOCK as franchiseCareerVaultFromBlock,
} from "@rico-matrix/contracts";
import legacyStats from "../public/legacy-stats.json";

// p: extra legacy partners, r: legacy RICO received (wei), l: last legacy package payment (unix s).
const legacyRaw = (legacyStats as { data: Record<string, { p?: number; r?: string; l?: number }> }).data;

// Server-side, read-only reads for the public proof page, its API and the shareable royalty card.
export const lookupClient = createPublicClient({
  chain: bsc,
  transport: fallback(
    [process.env.BSC_RPC_URL, process.env.NEXT_PUBLIC_BSC_RPC_URL, "https://bsc-dataseed.binance.org", "https://bsc-rpc.publicnode.com"]
      .filter((u): u is string => Boolean(u && u.trim()))
      .map((u) => http(u, { timeout: 20_000 })),
  ),
  batch: { multicall: true },
});

export const hub = { address: franchiseHubContract.address, abi: franchiseHubContract.abi } as const;
const lens = { address: franchiseLensContract.address, abi: franchiseLensContract.abi } as const;
const career = { address: franchiseCareerVaultContract.address, abi: franchiseCareerVaultContract.abi } as const;

export type LicenseTuple = readonly [bigint, Address, bigint];

export type AccountData = {
  address: Address;
  licenseId: number;
  totalLicenses: number;
  referrer: Address;
  // License id of the referrer (0 when there is none) — lookups are by id.
  referrerId: number;
  partnersOnChain: number;
  track1Unlocked: number;
  track2Unlocked: number;
  track1EarnedUSD: string;
  track2EarnedUSD: string;
  track1Cycles: number;
  track2Cycles: number;
  royaltyAvailableUSD: string;
  royaltyClaimedUSD: string;
  royaltyShareBps: number;
  ricoTotal: string;
  ricoReceived: string;
  ricoPending: string;
  teamSize: number | null;
  teamVolumeUSD: string | null;
  directLegs: number | null;
};

const str = (v: unknown) => (typeof v === "bigint" ? v.toString() : String(v ?? "0"));

const ZERO_ADDRESS = /^0x0{40}$/i;

// Parses a license id from user input. Digits only (an optional leading "#" is fine).
export function parseLicenseId(raw: string | null | undefined): number | null {
  const m = /^#?(\d{1,9})$/.exec((raw ?? "").trim());
  const id = m ? Number(m[1]) : 0;
  return id > 0 ? id : null;
}

// Number of licenses issued so far — i.e. how many users exist. Ids run 1..total.
export async function getTotalLicenses(): Promise<number> {
  return Number(await lookupClient.readContract({ ...hub, functionName: "lastLicenseId" }));
}

// License id -> wallet address, or null when no license has that id.
export async function addressForLicenseId(id: number): Promise<Address | null> {
  try {
    const a = (await lookupClient.readContract({ ...hub, functionName: "idToAddress", args: [BigInt(id)] })) as Address;
    return ZERO_ADDRESS.test(a) ? null : a;
  } catch {
    return null;
  }
}

// Purchases are only in events (the contracts keep no timestamp), indexed by the license holder.
// Registration buys Package 1 on both tracks. NewLicensePlaced is deliberately not used: it also
// fires when a slot recycles, which re-places the referrer without any purchase.
const PACKAGE_EVENTS = [
  parseAbiItem("event SoftwarePackagePurchased(address indexed licenseHolder, uint8 track, uint8 startTier, uint8 endTier, uint256 totalUSD)"),
  parseAbiItem("event ComputerLicenseRegistered(address indexed licenseHolder, address indexed referrerLicense, uint256 indexed licenseId, uint256 referrerId)"),
] as const;
const SUITE_FROM_BLOCK = franchiseCareerVaultFromBlock;
const PACKAGE_TTL_MS = 5 * 60 * 1000;
const packageCache = new Map<string, { at: number; value: number | null }>();

// Date of the holder's latest package purchase on any version: the v2.2 events, or the last package
// payment on the old contracts (legacy-stats `l`) when nothing newer exists. Needs an RPC that
// allows wide log ranges (the configured one does); if that read fails, the legacy date still stands.
export async function getLastPackageAt(address: Address): Promise<number | null> {
  const key = address.toLowerCase();
  const hit = packageCache.get(key);
  if (hit && Date.now() - hit.at < PACKAGE_TTL_MS) return hit.value;
  const legacyAt = legacyRaw[key]?.l ?? null;
  try {
    const head = await lookupClient.getBlockNumber();
    const logs = await lookupClient.request({
      method: "eth_getLogs",
      params: [
        {
          address: hub.address,
          topics: [PACKAGE_EVENTS.map((e) => toEventSelector(e)), pad(address, { size: 32 })],
          fromBlock: `0x${SUITE_FROM_BLOCK.toString(16)}`,
          toBlock: `0x${head.toString(16)}`,
        },
      ],
    });
    const lastBlock = logs.reduce((max, l) => (l.blockNumber && BigInt(l.blockNumber) > max ? BigInt(l.blockNumber) : max), BigInt(0));
    const current = lastBlock > BigInt(0) ? Number((await lookupClient.getBlock({ blockNumber: lastBlock })).timestamp) : null;
    const value = current ?? legacyAt;
    packageCache.set(key, { at: Date.now(), value });
    return value;
  } catch {
    return legacyAt;
  }
}

// Returns null when the address holds no license.
export async function readAccount(address: Address): Promise<AccountData | null> {
  const [license, summary, dashboard, lastId] = await Promise.all([
    lookupClient.readContract({ ...hub, functionName: "licenses", args: [address] }) as Promise<LicenseTuple>,
    lookupClient.readContract({ ...lens, functionName: "getLicenseFullSummary", args: [address] }) as Promise<Record<string, unknown>>,
    (lookupClient.readContract({ ...career, functionName: "getCareerDashboard", args: [address] }) as Promise<Record<string, unknown>>).catch(
      () => null,
    ),
    lookupClient.readContract({ ...hub, functionName: "lastLicenseId" }) as Promise<bigint>,
  ]);

  const id = Number(license[0]);
  if (id === 0) return null;

  const referrerId = ZERO_ADDRESS.test(license[1])
    ? 0
    : Number(((await lookupClient.readContract({ ...hub, functionName: "licenses", args: [license[1]] })) as LicenseTuple)[0]);

  return {
    address,
    licenseId: id,
    totalLicenses: Number(lastId),
    referrer: license[1],
    referrerId,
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
  };
}

// Pre-v2.2 values that live off-chain (see hooks/useLegacyStats.ts).
const legacy = legacyRaw;
export const serverLegacyPartners = (address: string) => legacy[address.toLowerCase()]?.p ?? 0;
export const serverLegacyRicoWei = (address: string) => {
  const r = legacy[address.toLowerCase()]?.r;
  try {
    return r ? BigInt(r) : BigInt(0);
  } catch {
    return BigInt(0);
  }
};

// referrer (lowercase) -> direct referrals. Rebuilt at most every 5 minutes.
type Child = { address: Address; id: number };
type ReferralIndex = { builtAt: number; lastId: number; children: Map<string, Child[]> };
let referralIndex: ReferralIndex | null = null;
let building: Promise<ReferralIndex> | null = null;
const INDEX_TTL_MS = 5 * 60 * 1000;
const CHUNK = 400;

async function buildIndex(): Promise<ReferralIndex> {
  const lastId = Number(await lookupClient.readContract({ ...hub, functionName: "lastLicenseId" }));
  const ids = Array.from({ length: lastId }, (_, i) => i + 1);
  const holders: Address[] = [];
  for (let i = 0; i < ids.length; i += CHUNK) {
    const res = await lookupClient.multicall({
      contracts: ids.slice(i, i + CHUNK).map((id) => ({ ...hub, functionName: "idToAddress", args: [BigInt(id)] }) as const),
      allowFailure: true,
    });
    res.forEach((r) => holders.push((r.status === "success" ? r.result : "0x0000000000000000000000000000000000000000") as Address));
  }
  const children = new Map<string, Child[]>();
  for (let i = 0; i < holders.length; i += CHUNK) {
    const slice = holders.slice(i, i + CHUNK);
    const res = await lookupClient.multicall({
      contracts: slice.map((a) => ({ ...hub, functionName: "licenses", args: [a] }) as const),
      allowFailure: true,
    });
    res.forEach((r, k) => {
      if (r.status !== "success") return;
      const [id, referrer] = r.result as LicenseTuple;
      if (id === BigInt(0) || /^0x0{40}$/i.test(referrer)) return;
      const key = referrer.toLowerCase();
      const list = children.get(key) ?? [];
      list.push({ address: slice[k], id: Number(id) });
      children.set(key, list);
    });
  }
  return { builtAt: Date.now(), lastId, children };
}

export async function getReferralIndex(): Promise<ReferralIndex> {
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
