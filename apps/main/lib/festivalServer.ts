import { formatUnits, type Address } from "viem";
import { festivalPromoContract, franchiseMigratorContract } from "@rico-matrix/contracts";
import { hub, getTotalLicenses, lookupClient, type LicenseTuple } from "./lookup";
import {
  DEFAULT_FIRST_LICENSE_ID,
  DEFAULT_MODE,
  FOOD_ENDS_AT,
  IPHONE_ENDS_AT,
  QUALIFYING_TIER,
  REWARDS,
  applyTerms,
  batchOf,
  modeFromIndex,
  nextRelease,
  releasedPositions,
  type FestivalConfig,
  type FestivalMe,
  type FestivalMode,
  type FestivalOverview,
  type Leader,
  type MyReferral,
  type MyReward,
  type RewardDef,
  type RewardKey,
  type RewardLive,
} from "./festival";

// Server-side reads for /api/festival (the /bonus page). A referee counts when they registered in the promo window (license id from
// the first eligible id), are not a migrated legacy wallet, and reached Package 5 on the track(s) the mode asks for.
// This mirrors FestivalPromo.checkReferee, so the numbers match what the contract will accept.

const ZERO = /^0x0{40}$/i;
const CHUNK = 400;
const TTL_MS = 45_000;
const MAX_PENDING = 300;
const LEADERS = 15;
const MAX_REFERRALS_SHOWN = 400;

type Referee = {
  address: Address;
  id: number;
  referrer: Address;
  qualifies: boolean;
  migrated: boolean;
  counted: boolean | null;
};

type ContractRewardRow = {
  target: number;
  cap: number | null;
  firstBatch: number | null;
  batchSize: number | null;
  eligible: number;
  released: number;
  nextRelease: number;
  claimed: number;
  shipped: number;
  finalized: boolean;
};

type Snapshot = {
  builtAt: number;
  config: FestivalConfig;
  registeredSince: number;
  referees: Referee[];
  contract: { address: string; ricoBalance: string; ricoOwed: string; paused: boolean; rewards: ContractRewardRow[] } | null;
};

type CallResult<T> = { status: "success"; result: T } | { status: "failure"; error?: unknown };

// Types for dynamically built multicall batches are not worth spelling out; results are cast where they are read.
async function multi<T>(contracts: unknown[]): Promise<CallResult<T>[]> {
  const out: CallResult<T>[] = [];
  for (let i = 0; i < contracts.length; i += CHUNK) {
    const slice = contracts.slice(i, i + CHUNK);
    const res = (await lookupClient.multicall({ contracts: slice as never, allowFailure: true })) as CallResult<T>[];
    out.push(...res);
  }
  return out;
}

const ok = <T,>(r: CallResult<T> | undefined): T | undefined => (r && r.status === "success" ? r.result : undefined);

// ---------------------------------------------------------------- config and contract state

async function readContractState(): Promise<{ config: Partial<FestivalConfig>; contract: Snapshot["contract"] } | null> {
  const c = festivalPromoContract;
  if (!c) return null;
  try {
    const base = { address: c.address, abi: c.abi } as const;
    const [first, foodEnd, iphoneEnd, mode, tier, rewards, paused, balance, owed] = await Promise.all([
      lookupClient.readContract({ ...base, functionName: "firstEligibleLicenseId" }),
      lookupClient.readContract({ ...base, functionName: "foodEnd" }),
      lookupClient.readContract({ ...base, functionName: "iphoneEnd" }),
      lookupClient.readContract({ ...base, functionName: "mode" }),
      lookupClient.readContract({ ...base, functionName: "qualifyingTier" }),
      lookupClient.readContract({ ...base, functionName: "getRewards" }),
      lookupClient.readContract({ ...base, functionName: "paused" }),
      lookupClient.readContract({ ...base, functionName: "ricoBalance" }),
      lookupClient.readContract({ ...base, functionName: "ricoOwed" }),
    ]);
    return {
      config: {
        firstLicenseId: Number(first),
        foodEndsAt: Number(foodEnd) * 1000,
        iphoneEndsAt: Number(iphoneEnd) * 1000,
        mode: modeFromIndex(Number(mode)),
        qualifyingTier: Number(tier),
        source: "contract",
      },
      contract: {
        address: c.address,
        ricoBalance: formatUnits(balance, 18),
        ricoOwed: formatUnits(owed, 18),
        paused: Boolean(paused),
        rewards: rewards.map((r) => ({
          target: Number(r.target),
          cap: Number(r.cap) || null,
          firstBatch: Number(r.firstBatch) || null,
          batchSize: Number(r.batchSize) || null,
          eligible: Number(r.eligible),
          released: Number(r.released),
          nextRelease: Number(r.nextRelease),
          claimed: Number(r.claimed),
          shipped: Number(r.shipped),
          finalized: Boolean(r.finalized),
        })),
      },
    };
  } catch {
    return null; // contract unreachable: fall back to the hub-only view
  }
}

// ---------------------------------------------------------------- snapshot

let cache: { at: number; value: Snapshot } | null = null;
let building: Promise<Snapshot> | null = null;

async function buildSnapshot(): Promise<Snapshot> {
  const state = await readContractState();
  const config: FestivalConfig = {
    firstLicenseId: DEFAULT_FIRST_LICENSE_ID,
    mode: DEFAULT_MODE,
    qualifyingTier: QUALIFYING_TIER,
    foodEndsAt: FOOD_ENDS_AT,
    iphoneEndsAt: IPHONE_ENDS_AT,
    source: "default",
    ...state?.config,
  };

  const lastId = await getTotalLicenses();
  const count = Math.max(0, lastId - config.firstLicenseId + 1);
  const ids = Array.from({ length: count }, (_, i) => config.firstLicenseId + i);

  const holders = (await multi<Address>(ids.map((id) => ({ ...hub, functionName: "idToAddress", args: [BigInt(id)] })))).map(
    (r) => ok(r) ?? ("0x0000000000000000000000000000000000000000" as Address),
  );
  const lic = await multi<LicenseTuple>(holders.map((a) => ({ ...hub, functionName: "licenses", args: [a] })));

  const candidates: { address: Address; id: number; referrer: Address }[] = [];
  holders.forEach((address, i) => {
    const row = ok(lic[i]);
    if (!row || ZERO.test(address) || row[0] === BigInt(0)) return;
    if (ZERO.test(row[1]) || row[1].toLowerCase() === address.toLowerCase()) return;
    candidates.push({ address, id: Number(row[0]), referrer: row[1] });
  });

  const [t1, t2, migratedRes, countedRes] = await Promise.all([
    multi<boolean>(candidates.map((c) => ({ ...hub, functionName: "isPackageActive", args: [c.address, 1, config.qualifyingTier] }))),
    multi<boolean>(candidates.map((c) => ({ ...hub, functionName: "isPackageActive", args: [c.address, 2, config.qualifyingTier] }))),
    multi<boolean>(candidates.map((c) => ({ ...franchiseMigratorContract, functionName: "isAccountMigrated", args: [c.address] }))),
    festivalPromoContract && state
      ? multi<boolean>(candidates.map((c) => ({ address: festivalPromoContract!.address, abi: festivalPromoContract!.abi, functionName: "counted", args: [c.address] })))
      : Promise.resolve(null),
  ]);

  const referees: Referee[] = candidates.map((c, i) => {
    const a = ok(t1[i]) === true;
    const b = ok(t2[i]) === true;
    const reached = qualifiesFor(config.mode, a, b);
    const migrated = ok(migratedRes[i]) === true;
    return {
      ...c,
      migrated,
      qualifies: reached && !migrated,
      counted: countedRes ? ok(countedRes[i]) === true : null,
    };
  });

  return { builtAt: Date.now(), config, registeredSince: holders.filter((a) => !ZERO.test(a)).length, referees, contract: state?.contract ?? null };
}

function qualifiesFor(mode: FestivalMode, t1: boolean, t2: boolean) {
  if (mode === "track1") return t1;
  if (mode === "track2") return t2;
  if (mode === "both") return t1 && t2;
  return t1 || t2;
}

async function getSnapshot(): Promise<Snapshot> {
  if (cache && Date.now() - cache.at < TTL_MS) return cache.value;
  if (!building) {
    building = buildSnapshot()
      .then((value) => {
        cache = { at: Date.now(), value };
        return value;
      })
      .finally(() => {
        building = null;
      });
  }
  // Serve the stale snapshot while a rebuild runs.
  return cache?.value ?? building;
}

// ---------------------------------------------------------------- overview

function qualifiedByReferrer(referees: Referee[]) {
  const map = new Map<string, number>();
  for (const r of referees) {
    if (!r.qualifies) continue;
    const key = r.referrer.toLowerCase();
    map.set(key, (map.get(key) ?? 0) + 1);
  }
  return map;
}

/** The prizes with the contract's live terms applied (targets, supplies and batches are owner-adjustable). */
const defsFor = (snap: Snapshot): RewardDef[] => REWARDS.map((r) => applyTerms(r, snap.contract?.rewards[r.index]));

const reachedKeys = (count: number, snap: Snapshot): RewardKey[] =>
  defsFor(snap).filter((r) => count >= r.target && (r.window === "iphone" || Date.now() <= snap.config.foodEndsAt)).map((r) => r.key);

function estimateRewards(byReferrer: Map<string, number>): RewardLive[] {
  return REWARDS.map((r) => {
    const reachedCount = [...byReferrer.values()].filter((n) => n >= r.target).length;
    const eligible = r.cap === null ? reachedCount : Math.min(reachedCount, r.cap);
    return {
      key: r.key,
      eligible,
      released: releasedPositions(r, eligible),
      nextRelease: nextRelease(r, eligible),
      claimed: 0,
      shipped: 0,
      finalized: false,
      source: "estimate" as const,
    };
  });
}

export async function getOverview(): Promise<FestivalOverview> {
  const snap = await getSnapshot();
  const byReferrer = qualifiedByReferrer(snap.referees);

  const top = [...byReferrer.entries()].sort((a, b) => b[1] - a[1]).slice(0, LEADERS);
  const ids = await multi<LicenseTuple>(top.map(([a]) => ({ ...hub, functionName: "licenses", args: [a as Address] })));
  const recorded = festivalPromoContract && snap.contract
    ? await Promise.all([
        multi<bigint>(top.map(([a]) => ({ address: festivalPromoContract!.address, abi: festivalPromoContract!.abi, functionName: "foodCount", args: [a as Address] }))),
        multi<bigint>(top.map(([a]) => ({ address: festivalPromoContract!.address, abi: festivalPromoContract!.abi, functionName: "totalCount", args: [a as Address] }))),
      ])
    : null;

  const leaders: Leader[] = top.map(([address, qualified], i) => ({
    address,
    licenseId: Number(ok(ids[i])?.[0] ?? 0),
    qualified,
    recordedFood: recorded ? Number(ok(recorded[0][i]) ?? 0) : null,
    recordedTotal: recorded ? Number(ok(recorded[1][i]) ?? 0) : null,
    reached: reachedKeys(qualified, snap),
  }));

  const rewards: RewardLive[] = snap.contract
    ? REWARDS.map((r, i) => ({ key: r.key, ...snap.contract!.rewards[i], source: "contract" as const }))
    : estimateRewards(byReferrer);

  const pendingAll = snap.contract ? snap.referees.filter((r) => r.qualifies && r.counted === false) : [];

  return {
    ok: true,
    config: snap.config,
    contract: snap.contract ? { address: snap.contract.address, ricoBalance: snap.contract.ricoBalance, ricoOwed: snap.contract.ricoOwed, paused: snap.contract.paused } : null,
    rewards,
    totals: {
      newLicenses: snap.registeredSince,
      qualifiedReferees: snap.referees.filter((r) => r.qualifies).length,
      referrers: byReferrer.size,
    },
    leaders,
    pending: { count: pendingAll.length, referees: pendingAll.slice(0, MAX_PENDING).map((r) => r.address) },
    asOf: snap.builtAt,
  };
}

// ---------------------------------------------------------------- one wallet

export async function getMe(address: Address): Promise<FestivalMe> {
  const snap = await getSnapshot();
  const license = (await lookupClient.readContract({ ...hub, functionName: "licenses", args: [address] })) as LicenseTuple;
  const licenseId = Number(license[0]);

  const mine = snap.referees
    .filter((r) => r.referrer.toLowerCase() === address.toLowerCase())
    .sort((a, b) => a.id - b.id)
    .slice(0, MAX_REFERRALS_SHOWN);

  // Highest package reached on either track, up to the qualifying package (everyone starts on 1), so unfinished
  // referees show how far along they are. The qualifying package is the contract's live setting.
  const goal = snap.config.qualifyingTier;
  const span = Math.max(0, goal - 1); // packages 2..goal
  const tierCalls = mine.flatMap((r) =>
    [1, 2].flatMap((track) => Array.from({ length: span }, (_, n) => ({ ...hub, functionName: "isPackageActive", args: [r.address, track, n + 2] }))),
  );
  const tiers = tierCalls.length ? await multi<boolean>(tierCalls) : [];

  const referrals: MyReferral[] = mine.map((r, i) => {
    let tier = 1;
    for (let k = 0; k < span * 2; k++) {
      if (ok(tiers[i * span * 2 + k]) === true) tier = Math.max(tier, 2 + (k % span));
    }
    return { address: r.address, licenseId: r.id, tier, qualifies: r.qualifies, counted: r.counted, migrated: r.migrated };
  });
  const live = mine.filter((r) => r.qualifies).length;

  let recorded: FestivalMe["recorded"] = null;
  let rewards: MyReward[];
  let source: FestivalMe["source"] = "estimate";

  if (festivalPromoContract && snap.contract) {
    try {
      const [food, total, barred, status] = await lookupClient.readContract({
        address: festivalPromoContract.address,
        abi: festivalPromoContract.abi,
        functionName: "getUser",
        args: [address],
      });
      recorded = { food: Number(food), total: Number(total), barred: Boolean(barred) };
      const defs = defsFor(snap);
      rewards = defs.map((r, i) => {
        const s = status[i];
        const position = Number(s.position);
        const target = r.window === "iphone" ? Number(total) : Number(food);
        return {
          key: r.key,
          reached: s.reached,
          position,
          batch: Number(s.batch),
          released: s.released,
          claimed: s.claimed,
          shipped: s.shipped,
          soldOut: s.reached && position === 0 && !barred && target >= r.target,
        };
      });
      source = "contract";
    } catch {
      rewards = estimateMine(live, snap);
    }
  } else {
    rewards = estimateMine(live, snap);
  }

  return { ok: true, address, licenseId: licenseId || null, registered: licenseId > 0, referrals, live, recorded, rewards, source };
}

function estimateMine(live: number, snap: Snapshot): MyReward[] {
  return REWARDS.map((r: RewardDef) => ({
    key: r.key,
    reached: live >= r.target && (r.window === "iphone" || Date.now() <= snap.config.foodEndsAt),
    position: 0,
    batch: batchOf(r, 0),
    released: false,
    claimed: false,
    shipped: false,
    soldOut: false,
  }));
}

// ---------------------------------------------------------------- winners (admin)

export type WinnerRow = {
  reward: RewardKey;
  position: number;
  batch: number;
  wallet: string;
  released: boolean;
  claimed: boolean;
  shipped: boolean;
  /** True before the contract is live: worked out from the hub, so slot order and status are not final. */
  estimate: boolean;
};

const SLOT_PAGE = 500;

/**
 * Every wallet holding a prize slot. With the contract live this is read from its slot list (exact order, claim and
 * shipping status); before that it is estimated from the hub, so the team can start collecting contact details early.
 */
export async function getWinnerWallets(): Promise<{ live: boolean; winners: WinnerRow[] }> {
  const snap = await getSnapshot();
  const c = festivalPromoContract;
  const rows: WinnerRow[] = [];

  if (c && snap.contract) {
    for (const def of defsFor(snap)) {
      const info = snap.contract.rewards[def.index];
      const holders: string[] = [];
      for (let off = 0; off < info.eligible; off += SLOT_PAGE) {
        const page = await lookupClient.readContract({
          address: c.address,
          abi: c.abi,
          functionName: "getSlotHolders",
          args: [def.index, BigInt(off), BigInt(SLOT_PAGE)],
        });
        holders.push(...page);
      }
      const status = (fn: "claimed" | "shipped") =>
        multi<boolean>(holders.map((h) => ({ address: c.address, abi: c.abi, functionName: fn, args: [def.index, h as Address] })));
      const [claimed, shipped] = await Promise.all([status("claimed"), status("shipped")]);
      holders.forEach((wallet, i) => {
        const position = i + 1;
        rows.push({
          reward: def.key,
          position,
          batch: batchOf(def, position),
          wallet: wallet.toLowerCase(),
          released: position <= info.released,
          claimed: ok(claimed[i]) === true,
          shipped: ok(shipped[i]) === true,
          estimate: false,
        });
      });
    }
    return { live: true, winners: rows };
  }

  const byReferrer = [...qualifiedByReferrer(snap.referees).entries()].sort((a, b) => b[1] - a[1]);
  for (const def of REWARDS) {
    if (def.window === "food" && Date.now() > snap.config.foodEndsAt) continue;
    const reached = byReferrer.filter(([, n]) => n >= def.target).slice(0, def.cap ?? undefined);
    reached.forEach(([wallet], i) =>
      rows.push({ reward: def.key, position: i + 1, batch: batchOf(def, i + 1), wallet, released: false, claimed: false, shipped: false, estimate: true }),
    );
  }
  return { live: false, winners: rows };
}
