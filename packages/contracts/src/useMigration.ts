"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { formatUnits } from "viem";
import { useAccount, usePublicClient, useReadContracts, useWriteContract } from "wagmi";

import {
  IS_MIGRATION_LIVE,
  IS_STAKE_MIGRATION_LIVE,
  MIGRATION_CLOSES_AT,
  RICO_STAKING_CONTRACT_ADDRESS,
  RICO_STAKING_V2_ADDRESS,
  STAKING_MIGRATOR_ADDRESS,
  TOKEN_CONTRACT_ADDRESS,
  TOKEN_MIGRATOR_ADDRESS,
  RICO_TOKEN_V2_ADDRESS,
  RICO_STAKING_ABI,
  USDT_ABI,
} from "./constants";
import {
  RICO_STAKING_V2_ABI,
  STAKING_MIGRATOR_ABI,
  TOKEN_MIGRATOR_ABI,
} from "./upgradeAbi";

// The migrators are BSC-only. Both apps read them through this chain id
// explicitly rather than through the connected chain, so a user sitting on
// Polygon still sees their real migration status instead of zeroes.
const HUB_CHAIN_ID = 56;
const ZERO = BigInt(0);

export type LegacyStakePosition = {
  index: number;
  amount: bigint;
  startTime: number;
  duration: number;
  apyBps: number;
  /** Unix seconds at which the lock matures. */
  endsAt: number;
  /** Still locked, so the legacy contract will charge its exit penalty. */
  locked: boolean;
};

export type MigrationStatus = {
  /** Contracts are deployed and the address env vars are set. */
  live: boolean;
  stakeLive: boolean;

  /** Window state. */
  isOpen: boolean;
  /** Unix seconds the migration window opened. */
  startedAt: number;
  /**
   * When migration actually closes for users: the earlier of the contract's
   * own deadline and the announced close date (MIGRATION_CLOSES_AT). Drives
   * every countdown and open/closed state in the UI.
   */
  deadline: number;
  secondsLeft: number;
  /** The migrator's raw on-chain deadline, whether or not it is the binding one. */
  contractDeadline: number;
  /** True when the announced close lands before the contract's deadline. */
  closesEarly: boolean;

  /** Token swap. */
  legacyBalance: bigint;
  legacyAllowance: bigint;
  newTokenBalance: bigint;
  amountIfAll: bigint;
  alreadyMigrated: bigint;
  needsApproval: boolean;
  hasTokensToMigrate: boolean;

  /**
   * New RICO the token migrator actually holds. It mints nothing — every swap
   * is paid out of this reserve — so `migrate` reverts with
   * InsufficientReserve when the reserve cannot cover it, however open the
   * window is.
   */
  reserve: bigint;
  /** The reserve covers this wallet's whole legacy balance. */
  reserveCoversUser: boolean;
  /** Reserve is empty: nobody can migrate at all right now. */
  reserveEmpty: boolean;
  /** Owner has paused the token migrator. */
  migrationPaused: boolean;
  /** Owner has paused the staking migrator. */
  stakeMigrationPaused: boolean;
  /**
   * A token migration submitted right now would succeed. The UI gates its
   * Migrate button on this rather than on `isOpen`, so a user is never handed
   * a transaction that is certain to revert and burn their gas.
   */
  canMigrateTokens: boolean;

  /** Stake migration. */
  legacyPositions: LegacyStakePosition[];
  legacyStakeTotal: bigint;
  legacyKarma: bigint;
  snapshotTaken: boolean;
  stakeMigrated: boolean;
  newStakeTotal: bigint;
  compensationPool: bigint;
  compensationEnabled: boolean;
  /** Legacy RICO the staking migrator may pull — gates its Approve step. */
  stakeAllowance: bigint;
  /**
   * The least legacy RICO `migrate` will accept, from the contract's own
   * minimumLegacyReturn(cap): the snapshot total less the largest early-exit
   * penalty the old contract could charge (20%). The wallet must hold at
   * least this much, which is why positions have to be unstaked first.
   */
  stakeMinimumReturn: bigint;
  /** How much more legacy RICO the wallet needs before `migrate` succeeds. */
  stakeShortfall: bigint;
  /** The stake migration would go through right now. */
  canMigrateStake: boolean;
  /** Principal closed on the legacy contract since the snapshot. */
  stakeClosedSoFar: bigint;
  /** What `stakeMinimumReturn` is worth once the charge is grossed back up. */
  stakeWouldCredit: bigint;
  /** The compensation pool can cover the whole charge. */
  stakePoolCovers: boolean;
  /**
   * Legacy RICO that must stay in the wallet for a stake migration already in
   * progress. Once a snapshot is taken, `migrate` needs at least
   * stakeMinimumReturn back — and the token swap draws on the same balance.
   * Swapping it away leaves the stake migration permanently unfinishable:
   * the positions are already unstaked, so the original rate and lock date
   * are lost for good.
   */
  reservedForStake: bigint;
  /** Legacy RICO free to swap after that reservation. */
  swappableBalance: bigint;

  /**
   * Which step the user is on. Drives both the staking app's stepper and the
   * main app's "what do I still need to do" summary, so the two never
   * disagree about a user's position in the flow.
   */
  stakeStep: "none" | "snapshot" | "unstake" | "migrate" | "done";

  /** Anything at all left for this wallet to do. */
  hasWorkToDo: boolean;

  refetch: () => Promise<unknown>;
  isLoading: boolean;
};

const EMPTY: Omit<MigrationStatus, "refetch" | "isLoading"> = {
  live: false,
  stakeLive: false,
  isOpen: false,
  startedAt: 0,
  deadline: 0,
  secondsLeft: 0,
  contractDeadline: 0,
  closesEarly: false,
  legacyBalance: ZERO,
  legacyAllowance: ZERO,
  newTokenBalance: ZERO,
  amountIfAll: ZERO,
  alreadyMigrated: ZERO,
  needsApproval: false,
  hasTokensToMigrate: false,
  reserve: ZERO,
  reserveCoversUser: false,
  reserveEmpty: true,
  migrationPaused: false,
  stakeMigrationPaused: false,
  canMigrateTokens: false,
  legacyPositions: [],
  legacyStakeTotal: ZERO,
  legacyKarma: ZERO,
  snapshotTaken: false,
  stakeMigrated: false,
  newStakeTotal: ZERO,
  compensationPool: ZERO,
  compensationEnabled: false,
  stakeAllowance: ZERO,
  stakeMinimumReturn: ZERO,
  stakeShortfall: ZERO,
  canMigrateStake: false,
  stakeClosedSoFar: ZERO,
  stakeWouldCredit: ZERO,
  stakePoolCovers: false,
  reservedForStake: ZERO,
  swappableBalance: ZERO,
  stakeStep: "none",
  hasWorkToDo: false,
};

type PreviewTuple = readonly [bigint, bigint, bigint, bigint, bigint, boolean];
type SnapshotPositionTuple = {
  amount: bigint;
  startTime: bigint;
  duration: bigint;
  apyBps: bigint;
};
type SnapshotTuple = readonly [
  boolean, // taken
  boolean, // migrated
  bigint, // takenAt
  bigint, // totalAmount
  bigint, // karma
  readonly SnapshotPositionTuple[],
];

/**
 * One read of everything the migration flow needs, for one wallet.
 *
 * Deliberately read-only and shared: the staking app owns the write path, and
 * the main app only surfaces status and routes users over. Both call this so
 * the numbers on either side of that hand-off always match.
 */
export const useMigrationStatus = (): MigrationStatus => {
  const { address } = useAccount();

  const tokenMigrator = {
    address: TOKEN_MIGRATOR_ADDRESS,
    abi: TOKEN_MIGRATOR_ABI,
    chainId: HUB_CHAIN_ID,
  } as const;

  const stakingMigrator = {
    address: STAKING_MIGRATOR_ADDRESS,
    abi: STAKING_MIGRATOR_ABI,
    chainId: HUB_CHAIN_ID,
  } as const;

  const enabled = IS_MIGRATION_LIVE && Boolean(address);
  const client = usePublicClient({ chainId: HUB_CHAIN_ID });

  /**
   * Live legacy positions, scanned index by index.
   *
   * `previewLegacyPositions` compacts the list to active positions only and
   * carries no index, so the array offset is NOT the legacy index once a user
   * has closed anything. Unstaking by offset then targets the wrong slot and
   * reverts with "Stake inactive" — and every later position becomes
   * unreachable. `unstake(index)` needs the real one, so read it here.
   */
  const [scanned, setScanned] = useState<{ owner: string; list: LegacyStakePosition[] } | null>(null);
  const [scanTick, setScanTick] = useState(0);

  useEffect(() => {
    if (!enabled || !client || !address) return;
    let cancelled = false;

    (async () => {
      const found: LegacyStakePosition[] = [];
      const nowSeconds = Math.floor(Date.now() / 1000);
      let misses = 0;

      for (let index = 0; index < 24 && misses < 3; index += 1) {
        try {
          const raw = (await client.readContract({
            address: RICO_STAKING_CONTRACT_ADDRESS,
            abi: RICO_STAKING_ABI,
            functionName: "userStakes",
            args: [address, BigInt(index)],
          })) as readonly [bigint, bigint, bigint, bigint, bigint, bigint, boolean];

          misses = 0;
          const [amount, startTime, duration, apyPercent, , , isActive] = raw;
          if (!isActive || amount === ZERO) continue;

          const start = Number(startTime);
          const term = Number(duration);
          found.push({
            index, // the legacy index, which is what `unstake` takes
            amount,
            startTime: start,
            duration: term,
            apyBps: Number(apyPercent) * 100,
            endsAt: start + term,
            locked: nowSeconds < start + term,
          });
        } catch {
          misses += 1;
        }
      }

      if (!cancelled) setScanned({ owner: address, list: found });
    })();

    return () => {
      cancelled = true;
    };
  }, [address, client, enabled, scanTick]);

  const { data, refetch, isLoading } = useReadContracts({
    contracts: enabled
      ? [
          { ...tokenMigrator, functionName: "previewFor", args: [address!] },
          { ...tokenMigrator, functionName: "deadline" },
          { ...tokenMigrator, functionName: "isOpen" },
          {
            address: RICO_TOKEN_V2_ADDRESS,
            abi: USDT_ABI,
            chainId: HUB_CHAIN_ID,
            functionName: "balanceOf",
            args: [address!],
          },
          // The stake reads are appended unconditionally so the result indices
          // stay fixed; they simply resolve to undefined while the stake
          // migrator is unset.
          {
            ...stakingMigrator,
            functionName: "previewLegacyPositions",
            args: [address!],
          },
          { ...stakingMigrator, functionName: "getSnapshot", args: [address!] },
          { ...stakingMigrator, functionName: "compensationPool" },
          { ...stakingMigrator, functionName: "compensationEnabled" },
          {
            address: RICO_STAKING_V2_ADDRESS,
            abi: RICO_STAKING_V2_ABI,
            chainId: HUB_CHAIN_ID,
            functionName: "totalStakedBy",
            args: [address!],
          },
          { ...tokenMigrator, functionName: "startedAt" },
          {
            address: TOKEN_CONTRACT_ADDRESS,
            abi: USDT_ABI,
            chainId: HUB_CHAIN_ID,
            functionName: "allowance",
            args: [address!, STAKING_MIGRATOR_ADDRESS],
          },
          // Appended last so the indices above stay put.
          { ...tokenMigrator, functionName: "reserve" },
          { ...tokenMigrator, functionName: "paused" },
          { ...stakingMigrator, functionName: "paused" },
          // V2 reports the whole stake-migration position in one call, so the
          // UI no longer reconstructs the floor arithmetic itself.
          { ...stakingMigrator, functionName: "status", args: [address!] },
        ]
      : [],
    query: { enabled, refetchInterval: 30_000 },
  });

  return useMemo(() => {
    const refetchAll = async () => {
      setScanTick((n) => n + 1);
      return refetch();
    };

    const wrap = (extra: Partial<MigrationStatus>) => ({
      ...EMPTY,
      live: IS_MIGRATION_LIVE,
      stakeLive: IS_STAKE_MIGRATION_LIVE,
      refetch: refetchAll,
      isLoading,
      ...extra,
    });

    if (!enabled || !data) return wrap({});

    const results = data as ReadonlyArray<{ result?: unknown; status: string }>;
    const at = <T,>(i: number) => results[i]?.result as T | undefined;

    const preview = at<PreviewTuple>(0);
    const deadlineRaw = at<bigint>(1);
    const isOpen = Boolean(at<boolean>(2));
    const newTokenBalance = at<bigint>(3) ?? ZERO;

    const legacyBalance = preview?.[0] ?? ZERO;
    const legacyAllowance = preview?.[1] ?? ZERO;
    const amountIfAll = preview?.[2] ?? ZERO;
    const alreadyMigrated = preview?.[3] ?? ZERO;
    const secondsLeft = Number(preview?.[4] ?? ZERO);

    // --- stake side ---
    const legacyPreview = at<
      readonly [readonly SnapshotPositionTuple[], bigint, bigint]
    >(4);
    const snapshot = at<SnapshotTuple>(5);

    const nowSeconds = Math.floor(Date.now() / 1000);

    // The scan carries real legacy indices; the preview only has offsets, so
    // it is a stand-in for totals until the scan lands — never for unstaking.
    const legacyPositions: LegacyStakePosition[] =
      scanned && address && scanned.owner === address
        ? scanned.list
        : (legacyPreview?.[0] ?? []).map((p, offset) => {
            const startTime = Number(p.startTime);
            const duration = Number(p.duration);
            const endsAt = startTime + duration;
            return {
              index: offset,
              amount: p.amount,
              startTime,
              duration,
              apyBps: Number(p.apyBps),
              endsAt,
              locked: nowSeconds < endsAt,
            };
          });

    const snapshotTaken = Boolean(snapshot?.[0]);
    const stakeMigrated = Boolean(snapshot?.[1]);
    const legacyStakeTotal = snapshotTaken
      ? (snapshot?.[3] ?? ZERO)
      : (legacyPreview?.[1] ?? ZERO);

    // The legacy contract zeroes a position on unstake, so once a snapshot is
    // taken an empty live list is the signal that the user has completed the
    // unstake leg — not that they never had a stake.
    const stakeStep: MigrationStatus["stakeStep"] = !IS_STAKE_MIGRATION_LIVE
      ? "none"
      : stakeMigrated
        ? "done"
        : !snapshotTaken
          ? legacyPositions.length > 0
            ? "snapshot"
            : "none"
          : legacyPositions.length > 0
            ? "unstake"
            : "migrate";

    const hasTokensToMigrate = legacyBalance > ZERO;

    // The migrator is reserve-funded, so an open window is not enough: a swap
    // only succeeds while the reserve can cover the amount being swapped.
    const reserve = at<bigint>(11) ?? ZERO;
    const migrationPaused = Boolean(at<boolean>(12));
    const stakeMigrationPaused = Boolean(at<boolean>(13));
    const reserveCoversUser = hasTokensToMigrate && reserve >= amountIfAll;

    // The binding close is whichever comes first. The contract's deadline can
    // only ever be pushed further out, so an announced close is the only way
    // to bring the effective end date forward — and taking the minimum means
    // the UI never promises more time than the contract would allow.
    // V2 reports this directly rather than the UI deriving it. The previous
    // version forced a local copy of the floor maths, and that copy assumed
    // the wrong penalty — reading it from the contract removes the chance of
    // the two disagreeing again.
    const stakeStatus = at<readonly [boolean, boolean, bigint, bigint, bigint, bigint, boolean]>(14);
    const closedSoFar = stakeStatus?.[3] ?? ZERO;
    /// Legacy RICO to bring for the migration to go through.
    const stakeMinimumReturn = stakeStatus?.[4] ?? ZERO;
    /// What it will be worth once the charge is grossed back up.
    const stakeWouldCredit = stakeStatus?.[5] ?? ZERO;
    const stakePoolCovers = stakeStatus?.[6] ?? false;

    // Only while a snapshot is open and unmigrated is anything reserved.
    const stakeInProgress = IS_STAKE_MIGRATION_LIVE && snapshotTaken && !stakeMigrated;
    const reservedForStake = stakeInProgress
      ? legacyBalance < stakeMinimumReturn
        ? legacyBalance
        : stakeMinimumReturn
      : ZERO;

    const contractDeadline = Number(deadlineRaw ?? ZERO);
    const closesEarly =
      MIGRATION_CLOSES_AT > 0 && (contractDeadline === 0 || MIGRATION_CLOSES_AT < contractDeadline);
    const effectiveDeadline = closesEarly ? MIGRATION_CLOSES_AT : contractDeadline;
    const nowForClock = Math.floor(Date.now() / 1000);
    const effectiveSecondsLeft = closesEarly
      ? Math.max(0, MIGRATION_CLOSES_AT - nowForClock)
      : secondsLeft;

    return wrap({
      reserve,
      reserveCoversUser,
      reserveEmpty: reserve === ZERO,
      migrationPaused,
      stakeMigrationPaused,
      canMigrateTokens:
        isOpen &&
        !migrationPaused &&
        hasTokensToMigrate &&
        reserveCoversUser &&
        effectiveSecondsLeft > 0,
      isOpen: isOpen && effectiveSecondsLeft > 0,
      deadline: effectiveDeadline,
      contractDeadline,
      closesEarly,
      secondsLeft: effectiveSecondsLeft,
      legacyBalance,
      legacyAllowance,
      newTokenBalance,
      amountIfAll,
      alreadyMigrated,
      needsApproval: legacyAllowance < legacyBalance,
      hasTokensToMigrate,
      legacyPositions,
      legacyStakeTotal,
      legacyKarma: legacyPreview?.[2] ?? ZERO,
      snapshotTaken,
      stakeMigrated,
      newStakeTotal: at<bigint>(8) ?? ZERO,
      compensationPool: at<bigint>(6) ?? ZERO,
      compensationEnabled: Boolean(at<boolean>(7)),
      startedAt: Number(at<bigint>(9) ?? ZERO),
      stakeAllowance: at<bigint>(10) ?? ZERO,
      stakeMinimumReturn,
      // Hold back what an in-progress stake migration still needs, so the
      // token swap cannot quietly spend it.
      reservedForStake: reservedForStake,
      swappableBalance:
        legacyBalance > reservedForStake ? legacyBalance - reservedForStake : ZERO,
      stakeShortfall:
        legacyBalance >= stakeMinimumReturn ? ZERO : stakeMinimumReturn - legacyBalance,
      canMigrateStake:
        IS_STAKE_MIGRATION_LIVE &&
        snapshotTaken &&
        !stakeMigrated &&
        !stakeMigrationPaused &&
        stakeMinimumReturn > ZERO &&
        legacyBalance >= stakeMinimumReturn &&
        effectiveSecondsLeft > 0,
      stakeStep,
      hasWorkToDo:
        isOpen && (hasTokensToMigrate || (stakeStep !== "none" && stakeStep !== "done")),
    });
  }, [address, data, enabled, isLoading, refetch, scanned]);
};

/**
 * The write half of the migration flow. Lives in the staking app only — the
 * main app imports `useMigrationStatus` and links across rather than
 * duplicating these calls, so there is exactly one place that can send a
 * migration transaction.
 */
export const useMigrationActions = () => {
  const { writeContractAsync } = useWriteContract();

  const approveLegacyFor = useCallback(
    (spender: `0x${string}`, amount: bigint) =>
      writeContractAsync({
        address: TOKEN_CONTRACT_ADDRESS,
        abi: USDT_ABI,
        chainId: HUB_CHAIN_ID,
        functionName: "approve",
        args: [spender, amount],
      }),
    [writeContractAsync],
  );

  return {
    /** Approve the token migrator to pull `amount` of legacy RICO. */
    approveTokenMigrator: (amount: bigint) =>
      approveLegacyFor(TOKEN_MIGRATOR_ADDRESS, amount),

    /** Approve the staking migrator to pull the unstaked legacy RICO. */
    approveStakingMigrator: (amount: bigint) =>
      approveLegacyFor(STAKING_MIGRATOR_ADDRESS, amount),

    migrateTokens: (amount: bigint) =>
      writeContractAsync({
        address: TOKEN_MIGRATOR_ADDRESS,
        abi: TOKEN_MIGRATOR_ABI,
        chainId: HUB_CHAIN_ID,
        functionName: "migrate",
        args: [amount],
      }),

    migrateAllTokens: () =>
      writeContractAsync({
        address: TOKEN_MIGRATOR_ADDRESS,
        abi: TOKEN_MIGRATOR_ABI,
        chainId: HUB_CHAIN_ID,
        functionName: "migrateAll",
      }),

    /** Step 1. Must run before the legacy unstake, which erases the records. */
    snapshotStakes: () =>
      writeContractAsync({
        address: STAKING_MIGRATOR_ADDRESS,
        abi: STAKING_MIGRATOR_ABI,
        chainId: HUB_CHAIN_ID,
        functionName: "snapshot",
      }),

    /** Step 2. Only the position's owner can withdraw it from the legacy contract. */
    unstakeLegacy: (index: number) =>
      writeContractAsync({
        address: RICO_STAKING_CONTRACT_ADDRESS,
        abi: RICO_STAKING_ABI,
        chainId: HUB_CHAIN_ID,
        functionName: "unstake",
        args: [BigInt(index)],
      }),

    /** Step 3. Swaps and reopens the positions on their original terms. */
    migrateStakes: (legacyAmount: bigint) =>
      writeContractAsync({
        address: STAKING_MIGRATOR_ADDRESS,
        abi: STAKING_MIGRATOR_ABI,
        chainId: HUB_CHAIN_ID,
        functionName: "migrate",
        args: [legacyAmount],
      }),
  };
};


// ===================================================================
//                       MIGRATION PROMPT
// ===================================================================

/**
 * How close the deadline is. The prompt re-opens each time a wallet crosses
 * into a more urgent tier, rather than showing once and never again: missing
 * the window is irreversible, and someone who dismissed it on day 1 deserves
 * another warning at day 27.
 */
export type MigrationUrgency = "normal" | "urgent" | "final";

const URGENT_AFTER = 7 * 24 * 60 * 60; // 7 days left
const FINAL_AFTER = 48 * 60 * 60; // 48 hours left

const TIER_RANK: Record<MigrationUrgency, number> = {
  normal: 0,
  urgent: 1,
  final: 2,
};

const urgencyFor = (secondsLeft: number): MigrationUrgency => {
  if (secondsLeft <= FINAL_AFTER) return "final";
  if (secondsLeft <= URGENT_AFTER) return "urgent";
  return "normal";
};

const storageKey = (address: string) => `rico_migration_prompt_${address}`;

/**
 * localStorage throws outright in some privacy modes, so every access is
 * wrapped. A failure means "not seen", which errs toward showing the notice —
 * the right way to fail for a deadline the user cannot miss twice.
 */
const readSeenTier = (address: string): MigrationUrgency | null => {
  try {
    const raw = window.localStorage.getItem(storageKey(address));
    if (!raw) return null;
    return raw in TIER_RANK ? (raw as MigrationUrgency) : null;
  } catch {
    return null;
  }
};

const writeSeenTier = (address: string, tier: MigrationUrgency) => {
  try {
    window.localStorage.setItem(storageKey(address), tier);
  } catch {
    // Nothing to do — the notice simply shows again next visit.
  }
};

export type MigrationPrompt = {
  open: boolean;
  urgency: MigrationUrgency;
  status: MigrationStatus;
  /** Dismiss, and do not show this tier again for this wallet. */
  dismiss: () => void;
  /** Close for now; it may reappear on the next visit. */
  close: () => void;
};

/**
 * Decides whether to show the migration notice for the connected wallet.
 *
 * Opens only when there is genuinely something to do — contracts deployed,
 * window open, and this wallet holds legacy tokens or has an unmigrated stake.
 * Both apps use this so the notice appears and disappears in lockstep.
 */
export const useMigrationPrompt = (): MigrationPrompt => {
  const { address } = useAccount();
  const status = useMigrationStatus();
  const [open, setOpen] = useState(false);

  const urgency = urgencyFor(status.secondsLeft);
  const shouldPrompt =
    status.live && status.isOpen && status.hasWorkToDo && Boolean(address);

  useEffect(() => {
    if (!shouldPrompt || !address) {
      setOpen(false);
      return;
    }

    // Show when never seen, or when the deadline has escalated since the
    // last dismissal.
    const seen = readSeenTier(address);
    if (seen === null || TIER_RANK[urgency] > TIER_RANK[seen]) {
      setOpen(true);
    }
  }, [address, shouldPrompt, urgency]);

  const dismiss = useCallback(() => {
    setOpen(false);
    if (address) writeSeenTier(address, urgency);
  }, [address, urgency]);

  const close = useCallback(() => setOpen(false), []);

  return { open: open && shouldPrompt, urgency, status, dismiss, close };
};

// ===================================================================
//              WHAT WILL MIGRATE — before the migrators exist
// ===================================================================

export type LegacyHoldings = {
  loading: boolean;
  balance: bigint;
  positions: LegacyStakePosition[];
  stakedTotal: bigint;
  karma: bigint;
};

/**
 * A wallet's old RICO balance and active positions on the old staking
 * contract, read directly — no migrator needed. Lets the migrate pages show
 * what will carry across before the migration contracts are deployed.
 */
export const useLegacyHoldings = (enabled = true): LegacyHoldings => {
  const { address } = useAccount();
  const client = usePublicClient({ chainId: HUB_CHAIN_ID });
  const on = enabled && Boolean(address);

  const { data } = useReadContracts({
    contracts: on
      ? [
          {
            address: TOKEN_CONTRACT_ADDRESS,
            abi: USDT_ABI,
            chainId: HUB_CHAIN_ID,
            functionName: "balanceOf",
            args: [address!],
          },
          {
            address: RICO_STAKING_CONTRACT_ADDRESS,
            abi: RICO_STAKING_ABI,
            chainId: HUB_CHAIN_ID,
            functionName: "userKarma",
            args: [address!],
          },
        ]
      : [],
    query: { enabled: on, refetchInterval: 60_000 },
  });

  const [scan, setScan] = useState<{ owner: string; list: LegacyStakePosition[] } | null>(null);

  useEffect(() => {
    if (!on || !client || !address) return;
    let cancelled = false;
    (async () => {
      const list: LegacyStakePosition[] = [];
      const now = Math.floor(Date.now() / 1000);
      let misses = 0;
      // Public array getter with no length: probe until reads stop.
      for (let index = 0; index < 24 && misses < 3; index += 1) {
        try {
          const raw = (await client.readContract({
            address: RICO_STAKING_CONTRACT_ADDRESS,
            abi: RICO_STAKING_ABI,
            functionName: "userStakes",
            args: [address, BigInt(index)],
          })) as readonly [bigint, bigint, bigint, bigint, bigint, bigint, boolean];
          if (raw[0] === ZERO && raw[1] === ZERO) {
            misses += 1;
            continue;
          }
          misses = 0;
          if (!raw[6] || raw[0] === ZERO) continue;
          const startTime = Number(raw[1]);
          const duration = Number(raw[2]);
          list.push({
            index,
            amount: raw[0],
            startTime,
            duration,
            // Stored as a whole percent on the old contract.
            apyBps: Number(raw[3]) * 100,
            endsAt: startTime + duration,
            locked: now < startTime + duration,
          });
        } catch {
          misses += 1;
        }
      }
      if (!cancelled) setScan({ owner: address, list });
    })();
    return () => {
      cancelled = true;
    };
  }, [on, client, address]);

  const r = (data ?? []) as ReadonlyArray<{ result?: unknown }>;
  const positions = scan && scan.owner === address ? scan.list : [];

  return {
    loading: on && (!scan || scan.owner !== address),
    balance: (r[0]?.result as bigint | undefined) ?? ZERO,
    karma: (r[1]?.result as bigint | undefined) ?? ZERO,
    positions,
    stakedTotal: positions.reduce((sum, p) => sum + p.amount, ZERO),
  };
};

/** Shared formatter so both apps render migration amounts identically. */
export const formatRico = (value?: bigint, fractionDigits = 2) => {
  if (typeof value !== "bigint") return "0";
  const parsed = Number(formatUnits(value, 18));
  if (!Number.isFinite(parsed)) return "0";
  return parsed.toLocaleString(undefined, {
    maximumFractionDigits: fractionDigits,
  });
};

/**
 * 18-decimal amount as a plain number, for components like StatTile that
 * animate a numeric value. Precision past a float is irrelevant for display
 * and this keeps callers from round-tripping through a formatted string.
 */
export const ricoToNumber = (value?: bigint) => {
  if (typeof value !== "bigint") return 0;
  const parsed = Number(formatUnits(value, 18));
  return Number.isFinite(parsed) ? parsed : 0;
};

/** "12d 4h" / "3h 20m" / "closed" — used by every countdown in both apps. */
export const formatCountdown = (seconds: number) => {
  if (seconds <= 0) return "closed";
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
};
