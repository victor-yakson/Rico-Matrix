// Client-side mirror of RicoStakingV2's reward maths.
//
// The contract is the source of truth for what gets paid; these functions only
// drive the display. Doing it here instead of calling `positionInfo` per
// position means one read for the whole portfolio, and lets "earned" tick up
// live between refreshes — the same way the reference card's P&L moves.

export const YEAR_SECONDS = 365 * 86_400;
export const DAY_SECONDS = 86_400;
export const DEFAULT_CLAIM_INTERVAL = 30 * DAY_SECONDS;
const BPS = BigInt(10_000);
const YEAR = BigInt(YEAR_SECONDS);

/** On-chain position, as returned by `getStakes`. */
export type RawStake = {
  amount: bigint;
  startTime: number;
  duration: number;
  accruedUntil: number;
  lastClaimAt: number;
  apyBps: number;
  bonusBps: number;
  isActive: boolean;
  legacyTerms: boolean;
};

export type StakePosition = RawStake & { index: number };

export const unlocksAt = (s: RawStake) => s.startTime + s.duration;

export const isUnlocked = (s: RawStake, now: number) => now >= unlocksAt(s);

/** `(amount * apy * seconds) / (10_000 * year)`, truncated like the contract. */
export const rewardFor = (amount: bigint, apyBps: number, seconds: number) =>
  seconds <= 0
    ? BigInt(0)
    : (amount * BigInt(apyBps) * BigInt(Math.floor(seconds))) / (BPS * YEAR);

/** Reward accrued and not yet paid — what `claimRewards` would pay now. */
export const claimableNow = (s: RawStake, now: number) => {
  const cap = Math.min(now, unlocksAt(s));
  return rewardFor(s.amount, s.apyBps, cap - s.accruedUntil);
};

/** Reward still to be paid between now and unlock, excluding what's claimable. */
export const stillToEarn = (s: RawStake, now: number) => {
  const from = Math.max(now, s.accruedUntil);
  return rewardFor(s.amount, s.apyBps, unlocksAt(s) - from);
};

export const bonusAtUnlock = (s: RawStake) =>
  (s.amount * BigInt(s.bonusBps)) / BPS;

export const dailyReward = (s: Pick<RawStake, "amount" | "apyBps">) =>
  rewardFor(s.amount, s.apyBps, DAY_SECONDS);

export const nextClaimAt = (s: RawStake, interval = DEFAULT_CLAIM_INTERVAL) =>
  s.lastClaimAt + interval;

/** A claim would go through right now. */
export const canClaim = (s: RawStake, now: number, interval = DEFAULT_CLAIM_INTERVAL) =>
  now >= nextClaimAt(s, interval) && claimableNow(s, now) > BigInt(0);

export const elapsedShare = (s: RawStake, now: number) => {
  if (s.duration <= 0) return 1;
  return Math.min(1, Math.max(0, (now - s.startTime) / s.duration));
};

// ------------------------------------------------------------------
//  Lock timeline — the analogue of the reference card's SL → T1…T5 track
// ------------------------------------------------------------------

export type MilestoneStatus = "settled" | "earned" | "accruing" | "upcoming";

export type Milestone = {
  label: string;
  start: number;
  end: number;
  /**
   * For a settled segment, the segment's full nominal reward (shown dimmed —
   * it may have been paid here, on the legacy contract, or, for the period
   * before a migrated position arrived, not accrued here at all). Otherwise
   * only the part this contract will still pay: from whichever is later of
   * the segment start and `accruedUntil`, to the segment end.
   */
  reward: bigint;
  status: MilestoneStatus;
  /** 0–1 progress through this segment, for the accruing one. */
  progress: number;
};

/**
 * Splits a lock into milestones: whole years for multi-year plans, quarters
 * otherwise. A 5-year plan therefore gets five cards, like the reference's
 * five take-profit targets.
 */
export const buildMilestones = (s: RawStake, now: number): Milestone[] => {
  const years = s.duration / YEAR_SECONDS;
  const count = Number.isInteger(years) && years >= 2 ? years : s.duration >= 60 * DAY_SECONDS ? 4 : 1;
  const step = s.duration / count;

  return Array.from({ length: count }, (_, i) => {
    const start = Math.round(s.startTime + step * i);
    const end = i === count - 1 ? unlocksAt(s) : Math.round(s.startTime + step * (i + 1));
    let status: MilestoneStatus;
    if (end <= s.accruedUntil) status = "settled";
    else if (end <= now) status = "earned";
    else if (start <= now) status = "accruing";
    else status = "upcoming";

    const payableFrom = status === "settled" ? start : Math.max(start, s.accruedUntil);
    const reward = rewardFor(s.amount, s.apyBps, end - payableFrom);

    return {
      label: milestoneLabel(end - s.startTime, s.duration),
      start,
      end,
      reward,
      status,
      progress: status === "accruing" ? (now - start) / (end - start) : status === "upcoming" ? 0 : 1,
    };
  });
};

const milestoneLabel = (offset: number, duration: number) => {
  const years = offset / YEAR_SECONDS;
  if (Math.abs(years - Math.round(years)) < 1e-6 && years >= 1) return `Y${Math.round(years)}`;
  if (duration >= YEAR_SECONDS) return `${Math.round(offset / (30 * DAY_SECONDS))}M`;
  return `${Math.round(offset / DAY_SECONDS)}D`;
};

// ------------------------------------------------------------------
//  Formatting
// ------------------------------------------------------------------

export const planLabel = (duration: number) => {
  const years = duration / YEAR_SECONDS;
  if (Number.isInteger(years)) return `${years}Y`;
  return `${Math.round(duration / DAY_SECONDS)}D`;
};

export const planName = (duration: number) => {
  const years = duration / YEAR_SECONDS;
  if (Number.isInteger(years)) return years === 1 ? "1-Year Plan" : `${years}-Year Plan`;
  return `${Math.round(duration / DAY_SECONDS)}-Day Plan`;
};

export const formatApy = (apyBps: number) => {
  const pct = apyBps / 100;
  return `${Number.isInteger(pct) ? pct : pct.toFixed(2)}%`;
};

export const formatRicoAmount = (value: bigint, maxFraction = 2) => {
  const negative = value < BigInt(0);
  const abs = negative ? -value : value;
  const whole = abs / BigInt(1e18);
  const frac = Number(abs % BigInt(1e18)) / 1e18;
  const n = Number(whole) + frac;
  // Sub-1 amounts get extra precision so a fresh position's reward does not
  // read as a flat 0.00.
  const digits = n > 0 && n < 1 ? 4 : maxFraction;
  const text = n.toLocaleString("en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
  return negative ? `-${text}` : text;
};

/** Whole RICO for four-digit-plus amounts, cents below — for tight spots. */
export const formatRicoTight = (value: bigint) =>
  formatRicoAmount(value, value >= BigInt(1_000) * BigInt(1e18) ? 0 : 2);

/** "1.72M", "458.3K" at 100k and above; plain tight formatting below. */
export const formatRicoCompact = (value: bigint) => {
  const whole = Number(value / BigInt(1e18));
  if (whole >= 1_000_000) return `${(whole / 1_000_000).toFixed(2)}M`;
  if (whole >= 100_000) return `${(whole / 1_000).toFixed(1)}K`;
  return formatRicoTight(value);
};

/** "Aug 2027" — for helper lines too narrow for a full date. */
export const formatMonth = (seconds: number) =>
  new Date(seconds * 1000).toLocaleDateString("en-GB", { month: "short", year: "numeric" });

export const formatDate = (seconds: number) =>
  new Date(seconds * 1000).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

export const formatDateTime = (seconds: number) =>
  new Date(seconds * 1000).toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

/** "4y 211d", "12d 4h", "3h 20m", "45s" */
export const formatSpan = (seconds: number) => {
  const s = Math.max(0, Math.floor(seconds));
  const y = Math.floor(s / YEAR_SECONDS);
  const d = Math.floor((s % YEAR_SECONDS) / DAY_SECONDS);
  const h = Math.floor((s % DAY_SECONDS) / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (y > 0) return `${y}y ${d}d`;
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m`;
  return `${s}s`;
};

export const positionTag = (index: number) => `#${(index + 1).toString(16).padStart(4, "0")}`;
