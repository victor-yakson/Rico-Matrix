// Festival Promo: terms, shared types and the batch maths. Safe on the server and in the browser.
//
// The rules live on-chain in contracts/festival (FestivalPromo.sol). Everything here mirrors that contract so the
// /bonus page can show the same numbers before the contract is deployed; once NEXT_PUBLIC_FESTIVAL_PROMO_ADDRESS
// is set, the contract's own state replaces these estimates.

export type RewardKey = "rico" | "oil" | "rice" | "iphone";
export type FestivalMode = "either" | "track1" | "track2" | "both";

export type RewardDef = {
  key: RewardKey;
  /** Index in the contract's Reward enum. */
  index: 0 | 1 | 2 | 3;
  emoji: string;
  title: string;
  /** What the winner receives, in one line. */
  prize: string;
  /** Direct referrals needed. */
  target: number;
  /** Most winners (null = unlimited). */
  cap: number | null;
  /** Eligible users that release batch 1 (null = no batches, paid as soon as eligible). */
  firstBatch: number | null;
  /** Eligible users per later batch. */
  batchSize: number | null;
  /** Which deadline applies. */
  window: "food" | "iphone";
};

export const REWARDS: readonly RewardDef[] = [
  {
    key: "rico",
    index: 0,
    emoji: "🪙",
    title: "100 RICO",
    prize: "100 RICO tokens",
    target: 2,
    cap: null,
    firstBatch: null,
    batchSize: null,
    window: "food",
  },
  {
    key: "oil",
    index: 1,
    emoji: "🛢️",
    title: "Vegetable oil",
    prize: "5 litres of vegetable oil",
    target: 7,
    cap: 1500,
    firstBatch: 50,
    batchSize: 250,
    window: "food",
  },
  {
    key: "rice",
    index: 2,
    emoji: "🍚",
    title: "Rice + T-shirt",
    prize: "25 kg of rice and a T-shirt",
    target: 25,
    cap: 500,
    firstBatch: 20,
    batchSize: 100,
    window: "food",
  },
  {
    key: "iphone",
    index: 3,
    emoji: "📱",
    title: "iPhone 18 Pro Max",
    prize: "iPhone 18 Pro Max, 512 GB",
    target: 1200,
    cap: 150,
    firstBatch: 2,
    batchSize: 50,
    window: "iphone",
  },
] as const;

/** A prize with the contract's current terms applied (the owner can change targets, supplies and batches). */
export const applyTerms = (def: RewardDef, live?: Pick<RewardLive, "target" | "cap" | "firstBatch" | "batchSize">): RewardDef =>
  live && live.target !== undefined
    ? { ...def, target: live.target, cap: live.cap ?? null, firstBatch: live.firstBatch ?? null, batchSize: live.batchSize ?? null }
    : def;

export const rewardByKey = (key: RewardKey): RewardDef =>
  REWARDS.find((r) => r.key === key) as RewardDef;

/** Package a referee must reach (on the track(s) the mode asks for) to count. */
export const QUALIFYING_TIER = 5;

/** Last moment a referral counts: RICO, oil and rice end in December, the iPhone runs to June. Nigerian time. */
export const FOOD_ENDS_AT = Date.parse("2026-12-31T23:59:59+01:00");
export const IPHONE_ENDS_AT = Date.parse("2027-06-30T23:59:59+01:00");

/** Claims stay open this long after an incentive ends (CLAIM_GRACE in the contract). */
export const CLAIM_GRACE_MS = 90 * 24 * 60 * 60 * 1000;

/** The promo starts on 23 November 2026 (Nigerian time). Earlier sign-ups, and the referrers' earlier referrals, never count. */
export const PROMO_STARTS_AT = Date.parse("2026-11-23T00:00:00+01:00");

/**
 * First license id that counts: #3784 was the first sign-up on 23 November 2026 (hub events, 00:00 Nigerian time).
 * Everything registered before it is ignored. Override with NEXT_PUBLIC_FESTIVAL_FIRST_LICENSE_ID; once the contract
 * is configured, its `firstEligibleLicenseId` wins.
 */
export const DEFAULT_FIRST_LICENSE_ID =
  Number(process.env.NEXT_PUBLIC_FESTIVAL_FIRST_LICENSE_ID) || 3784;

const MODES: FestivalMode[] = ["either", "track1", "track2", "both"];
export const DEFAULT_MODE: FestivalMode = MODES.includes(
  process.env.NEXT_PUBLIC_FESTIVAL_MODE as FestivalMode,
)
  ? (process.env.NEXT_PUBLIC_FESTIVAL_MODE as FestivalMode)
  : "both"; // Package 5 on both tracks is the promo rule; the contract's own setting wins once it is live
/** Order of the contract's Mode enum. */
export const modeFromIndex = (i: number): FestivalMode => MODES[i] ?? "either";

/** Finishes the sentence "reaches Package 5 …". */
export const MODE_NOTE: Record<FestivalMode, string> = {
  either: "on either track",
  track1: "on Track 1",
  track2: "on Track 2",
  both: "on both tracks",
};

export const endsAtFor = (
  r: RewardDef,
  cfg?: { foodEndsAt: number; iphoneEndsAt: number },
) =>
  r.window === "iphone"
    ? (cfg?.iphoneEndsAt ?? IPHONE_ENDS_AT)
    : (cfg?.foodEndsAt ?? FOOD_ENDS_AT);

// ---------------------------------------------------------------- batch maths (same as FestivalPromo.sol)

/** Slots released for claiming when `eligible` users hold a slot. */
export function releasedPositions(
  r: RewardDef,
  eligible: number,
  finalized = false,
): number {
  if (r.cap === null || r.firstBatch === null || r.batchSize === null)
    return eligible;
  if (finalized || eligible >= r.cap) return eligible;
  if (eligible < r.firstBatch) return 0;
  return (
    r.firstBatch +
    Math.floor((eligible - r.firstBatch) / r.batchSize) * r.batchSize
  );
}

/** The eligible count that releases the next batch (0 = nothing left to release). */
export function nextRelease(
  r: RewardDef,
  eligible: number,
  finalized = false,
): number {
  if (
    r.cap === null ||
    r.firstBatch === null ||
    r.batchSize === null ||
    finalized ||
    eligible >= r.cap
  )
    return 0;
  const next =
    eligible < r.firstBatch
      ? r.firstBatch
      : r.firstBatch +
        (Math.floor((eligible - r.firstBatch) / r.batchSize) + 1) * r.batchSize;
  return Math.min(next, r.cap);
}

/** Batch a 1-based slot falls in (0 for RICO). */
export function batchOf(r: RewardDef, position: number): number {
  if (r.firstBatch === null || r.batchSize === null || position <= 0) return 0;
  if (position <= r.firstBatch) return 1;
  return 2 + Math.floor((position - r.firstBatch - 1) / r.batchSize);
}

/** The eligible count at which `batch` is released. */
export function batchReleaseAt(r: RewardDef, batch: number): number {
  if (r.firstBatch === null || r.batchSize === null || batch <= 0) return 0;
  const at = r.firstBatch + (batch - 1) * r.batchSize;
  return r.cap === null ? at : Math.min(at, r.cap);
}

// ---------------------------------------------------------------- API shapes

export type FestivalConfig = {
  firstLicenseId: number;
  mode: FestivalMode;
  qualifyingTier: number;
  foodEndsAt: number;
  iphoneEndsAt: number;
  /** Where the numbers come from: the deployed contract or the built-in defaults. */
  source: "contract" | "default";
};

export type RewardLive = {
  key: RewardKey;
  /** The contract's live terms (the owner can change them); absent before the contract is live. */
  target?: number;
  cap?: number | null;
  firstBatch?: number | null;
  batchSize?: number | null;
  eligible: number;
  released: number;
  nextRelease: number;
  claimed: number;
  shipped: number;
  finalized: boolean;
  /** "contract" = on-chain state, "estimate" = worked out from the hub (contract not live yet). */
  source: "contract" | "estimate";
};

export type Leader = {
  address: string;
  licenseId: number;
  /** Referees who reached Package 5 right now. */
  qualified: number;
  /** Counts recorded on the contract (null before it is live). */
  recordedFood: number | null;
  recordedTotal: number | null;
  reached: RewardKey[];
};

export type FestivalOverview = {
  ok: true;
  config: FestivalConfig;
  contract: {
    address: string;
    ricoBalance: string;
    ricoOwed: string;
    paused: boolean;
  } | null;
  rewards: RewardLive[];
  totals: { newLicenses: number; qualifiedReferees: number; referrers: number };
  leaders: Leader[];
  /** Qualified referees the contract has not counted yet (anyone can record them). */
  pending: { count: number; referees: string[] };
  asOf: number;
};

export type MyReferral = {
  address: string;
  licenseId: number;
  /** Highest package reached, 1 to 5 (5 means qualified on at least one track). */
  tier: number;
  qualifies: boolean;
  /** True once recorded on the contract (null before it is live). */
  counted: boolean | null;
  migrated: boolean;
};

export type MyReward = {
  key: RewardKey;
  reached: boolean;
  position: number;
  batch: number;
  released: boolean;
  claimed: boolean;
  shipped: boolean;
  /** Reached the target but the supply was already gone. */
  soldOut: boolean;
};

export type FestivalMe = {
  ok: true;
  address: string;
  licenseId: number | null;
  registered: boolean;
  referrals: MyReferral[];
  /** Referees who qualify right now. */
  live: number;
  recorded: { food: number; total: number; barred: boolean } | null;
  rewards: MyReward[];
  source: "contract" | "estimate";
};

export type FestivalError = { ok: false; error: string };

// ---------------------------------------------------------------- real photos and videos

/**
 * Real media for the 3D reel, found in /public/festival when the site is built:
 *   iphone.jpg  rice.jpg  oil.jpg  rico.jpg      a photo of that prize (shown as a 3D card, replacing the model)
 *   iphone.mp4  rice.mp4  oil.mp4  rico.mp4      a short video of that prize (adds a "Video" tab)
 *   reel.mp4                                     a looping background video behind the whole reel
 * Photos can be jpg, jpeg, png, webp or avif; videos mp4 or webm.
 */
export type FestivalMedia = Partial<
  Record<RewardKey, { photo?: string; video?: string }>
> & { reel?: string };
