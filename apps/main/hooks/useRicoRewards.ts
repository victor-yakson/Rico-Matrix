"use client";

import { useCallback, useMemo, useState } from "react";
import { formatUnits } from "viem";
import { toast } from "sonner";
import { RICO_CLAIM_DISABLED, RICO_CLAIM_DISABLED_MESSAGE } from "./useQuantuMatrix";
import {
  useAccount,
  useChainId,
  usePublicClient,
  useReadContracts,
  useWriteContract,
} from "wagmi";

import {
  RICO_REWARD_ENGINE_V2_ADDRESS,
  RICO_REWARD_ENGINE_V2_ABI,
} from "@rico-matrix/contracts";

// Hub-chain only. Every read pins chainId 56 so a user connected to a Spoke
// still sees their real rewards rather than an empty page.
const HUB_CHAIN_ID = 56;
const USD_DECIMALS = 18;
const ZERO = BigInt(0);

export type ThroneRecord = {
  winner: `0x${string}`;
  milestoneUSD: string;
  rewardRico: string;
  timestamp: number;
};

export type RewardBreakdown = {
  /** What the user spent on chapters, reconstructed from Hub state. */
  personalSpendUSD: string;
  /** Matrix/referral earnings, straight off the Hub's own accumulators. */
  matrixEarnedUSD: string;
  /** Volume recovered through the Merkle backfill. */
  backfilledUSD: string;
  totalVolumeUSD: string;
  creditedVolumeUSD: string;
  /** Volume that has grown since the last sync — press Sync to settle it. */
  unsyncedUSD: string;
  /** RICO owed, including what an immediate sync would add. */
  pendingRico: string;
  /** What the pool can actually pay right now. */
  claimableNowRico: string;
  claimedRico: string;
  thronesWon: number;
  nextMilestoneUSD: string;
};

export type RewardGlobalStats = {
  active: boolean;
  activatedAt: number;
  totalFundedRico: string;
  totalAccruedRico: string;
  totalClaimedRico: string;
  outstandingDebtRico: string;
  poolBalanceRico: string;
  throneCount: number;
  volumeCreditedUSD: string;
};

const fmt = (value?: bigint, decimals = 18) =>
  value !== undefined ? formatUnits(value, decimals) : "0";
const usd = (value?: bigint) => fmt(value, USD_DECIMALS);

type BreakdownStruct = {
  personalSpendUSD: bigint;
  matrixEarnedUSD: bigint;
  backfilledUSD: bigint;
  totalVolumeUSD: bigint;
  creditedVolumeUSD: bigint;
  unsyncedUSD: bigint;
  pendingRico: bigint;
  claimableNowRico: bigint;
  claimedRico: bigint;
  thronesWon: bigint;
  nextMilestoneUSD: bigint;
};

type GlobalTuple = readonly [
  boolean, bigint, bigint, bigint, bigint, bigint, bigint, bigint, bigint,
];

/**
 * Reads and drives RicoRewardEngineV2.
 *
 * Replaces `useRicoGiveaway`, which could only ever show what the off-chain
 * relayer had managed to record. Here `sync` recomputes from live Hub state, so
 * a user whose purchase the relayer dropped can settle it themselves.
 */
export const useRicoRewards = () => {
  const { address, isConnected } = useAccount();
  const chainId = useChainId();
  const hubClient = usePublicClient({ chainId: HUB_CHAIN_ID });
  const { writeContractAsync } = useWriteContract();
  /** Toast id of the write in flight ("reward-sync", "reward-claim", …). */
  const [pendingAction, setPendingAction] = useState<string | null>(null);
  /**
   * Formatted amount from the claim that just confirmed, or null. Drives the
   * "stake what you claimed" prompt; cleared when the user dismisses it.
   */
  const [justClaimed, setJustClaimed] = useState<string | null>(null);
  const loading = pendingAction !== null;

  const isHubChain = chainId === HUB_CHAIN_ID;

  const engine = useMemo(
    () =>
      ({
        address: RICO_REWARD_ENGINE_V2_ADDRESS,
        abi: RICO_REWARD_ENGINE_V2_ABI,
        chainId: HUB_CHAIN_ID,
      }) as const,
    [],
  );

  // Campaign-wide data — no wallet needed, so this renders for visitors too.
  const { data: globalData, refetch: refetchGlobal } = useReadContracts({
    contracts: [
      { ...engine, functionName: "getGlobalStats" },
      { ...engine, functionName: "cashbackBps" },
      { ...engine, functionName: "firstMilestoneUSD" },
      { ...engine, functionName: "milestoneStepUSD" },
      { ...engine, functionName: "throneRewardRico" },
      { ...engine, functionName: "isUnderfunded" },
      { ...engine, functionName: "backfillRoot" },
    ],
    query: { refetchInterval: 30_000 },
  });

  const g = (globalData ?? []) as ReadonlyArray<{ result?: unknown }>;
  const globalRaw = g[0]?.result as GlobalTuple | undefined;
  const cashbackBps = Number((g[1]?.result as bigint | undefined) ?? ZERO);
  const firstMilestoneUSD = usd(g[2]?.result as bigint | undefined);
  const milestoneStepUSD = usd(g[3]?.result as bigint | undefined);
  const throneRewardRico = fmt(g[4]?.result as bigint | undefined);
  const underfundedRaw = g[5]?.result as readonly [boolean, bigint] | undefined;
  const backfillRoot = g[6]?.result as `0x${string}` | undefined;

  const globalStats: RewardGlobalStats = useMemo(
    () => ({
      active: globalRaw?.[0] ?? false,
      activatedAt: Number(globalRaw?.[1] ?? ZERO),
      totalFundedRico: fmt(globalRaw?.[2]),
      totalAccruedRico: fmt(globalRaw?.[3]),
      totalClaimedRico: fmt(globalRaw?.[4]),
      outstandingDebtRico: fmt(globalRaw?.[5]),
      poolBalanceRico: fmt(globalRaw?.[6]),
      throneCount: Number(globalRaw?.[7] ?? ZERO),
      volumeCreditedUSD: usd(globalRaw?.[8]),
    }),
    [globalRaw],
  );

  // Per-wallet data.
  const { data: userData, refetch: refetchUser } = useReadContracts({
    contracts: address
      ? [
          { ...engine, functionName: "getUserBreakdown", args: [address] },
          { ...engine, functionName: "backfillClaimed", args: [address] },
        ]
      : [],
    query: { enabled: Boolean(address), refetchInterval: 30_000 },
  });

  const u = (userData ?? []) as ReadonlyArray<{ result?: unknown }>;
  const breakdownRaw = u[0]?.result as BreakdownStruct | undefined;
  const hasClaimedBackfill = Boolean(u[1]?.result);

  const breakdown: RewardBreakdown = useMemo(
    () => ({
      personalSpendUSD: usd(breakdownRaw?.personalSpendUSD),
      matrixEarnedUSD: usd(breakdownRaw?.matrixEarnedUSD),
      backfilledUSD: usd(breakdownRaw?.backfilledUSD),
      totalVolumeUSD: usd(breakdownRaw?.totalVolumeUSD),
      creditedVolumeUSD: usd(breakdownRaw?.creditedVolumeUSD),
      unsyncedUSD: usd(breakdownRaw?.unsyncedUSD),
      pendingRico: fmt(breakdownRaw?.pendingRico),
      claimableNowRico: fmt(breakdownRaw?.claimableNowRico),
      claimedRico: fmt(breakdownRaw?.claimedRico),
      thronesWon: Number(breakdownRaw?.thronesWon ?? ZERO),
      nextMilestoneUSD: usd(breakdownRaw?.nextMilestoneUSD),
    }),
    [breakdownRaw],
  );

  const hasUnsyncedVolume = (breakdownRaw?.unsyncedUSD ?? ZERO) > ZERO;
  // Boolean() keeps the type `boolean` — assignment narrowing would otherwise
  // fold it to the literal `false` while the claim switch is on.
  const canClaim = Boolean(
    (breakdownRaw?.claimableNowRico ?? ZERO) > ZERO && !RICO_CLAIM_DISABLED,
  );

  /** The pool cannot cover everything owed. Surfaced, not hidden. */
  const isPoolUnderfunded = Boolean(underfundedRaw?.[0]);
  const poolShortfallRico = fmt(underfundedRaw?.[1]);

  const hasBackfillRoot = Boolean(
    backfillRoot &&
      backfillRoot !==
        "0x0000000000000000000000000000000000000000000000000000000000000000",
  );

  const refetchAll = useCallback(async () => {
    await Promise.all([refetchGlobal(), refetchUser()]);
  }, [refetchGlobal, refetchUser]);

  /**
   * Runs a write with consistent guards, toasts and refetching, so each action
   * below is just its own contract call.
   */
  const run = useCallback(
    async (
      toastId: string,
      pendingLabel: string,
      successLabel: string,
      call: () => Promise<`0x${string}`>,
    ) => {
      try {
        if (!address) throw new Error("Connect your wallet to continue.");
        if (!isHubChain) {
          throw new Error("Switch to BNB Smart Chain to claim your rewards.");
        }
        if (!hubClient) throw new Error("BSC client unavailable. Reconnect your wallet.");

        setPendingAction(toastId);
        toast.info(pendingLabel, {
          id: toastId,
          description: "Confirm in your wallet.",
          duration: 10_000,
        });

        const hash = await call();
        toast.loading("Transaction submitted", {
          id: toastId,
          description: `${hash.slice(0, 10)}...${hash.slice(-8)}`,
        });

        const receipt = await hubClient.waitForTransactionReceipt({
          hash,
          confirmations: 1,
        });
        if (receipt.status !== "success") throw new Error("Transaction reverted.");

        toast.success(successLabel, { id: toastId, duration: 6_000 });
        await refetchAll();
        return hash;
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "Something went wrong.";
        // viem puts the contract's custom error name here, which is far more
        // useful than the raw "execution reverted".
        const revertName = (error as { shortMessage?: string })?.shortMessage;
        toast.error(revertName || message, { id: toastId, duration: 8_000 });
        return null;
      } finally {
        setPendingAction(null);
      }
    },
    [address, hubClient, isHubChain, refetchAll],
  );

  /**
   * Settle volume the Hub already knows about into RICO. Permissionless —
   * this is what removes the relayer from the critical path.
   */
  const syncMyRewards = useCallback(
    () =>
      run("reward-sync", "Syncing your volume...", "Rewards synced.", () =>
        writeContractAsync({ ...engine, functionName: "sync" }),
      ),
    [engine, run, writeContractAsync],
  );

  const claimRewards = useCallback(async () => {
    if (RICO_CLAIM_DISABLED) {
      toast.error(RICO_CLAIM_DISABLED_MESSAGE);
      return null;
    }
    // Captured before the write: once it confirms, claimableNowRico reads 0,
    // so the prompt would have nothing left to name.
    const claiming = breakdown.claimableNowRico;
    const hash = await run("reward-claim", "Claiming your $RICO...", "$RICO claimed.", () =>
      writeContractAsync({ ...engine, functionName: "claim" }),
    );
    if (hash) setJustClaimed(claiming);
    return hash;
  }, [breakdown.claimableNowRico, engine, run, writeContractAsync]);

  /**
   * Sync and claim back to back. Two transactions rather than one, because
   * the engine's own `syncAndClaim` re-enters through an external call and we
   * would rather the user see each step confirm.
   */
  const syncAndClaim = useCallback(async () => {
    if (RICO_CLAIM_DISABLED) {
      toast.error(RICO_CLAIM_DISABLED_MESSAGE);
      return null;
    }
    if (hasUnsyncedVolume) {
      const synced = await syncMyRewards();
      if (!synced) return null;
    }
    return claimRewards();
  }, [claimRewards, hasUnsyncedVolume, syncMyRewards]);

  /** Recover volume the old engine's relayer never recorded. */
  const claimBackfill = useCallback(
    (volumeUSD: bigint, proof: `0x${string}`[]) =>
      run(
        "reward-backfill",
        "Recovering your missed volume...",
        "Missed volume recovered — sync to turn it into $RICO.",
        () =>
          writeContractAsync({
            ...engine,
            functionName: "claimBackfill",
            args: [volumeUSD, proof],
          }),
      ),
    [engine, run, writeContractAsync],
  );

  const fetchThroneRecords = useCallback(
    async (offset: number, limit: number) => {
      if (!hubClient) return { records: [] as ThroneRecord[], total: 0 };

      try {
        const result = (await hubClient.readContract({
          address: RICO_REWARD_ENGINE_V2_ADDRESS,
          abi: RICO_REWARD_ENGINE_V2_ABI,
          functionName: "getThroneRecordsPaginated",
          args: [BigInt(offset), BigInt(limit)],
        })) as readonly [
          readonly {
            winner: `0x${string}`;
            milestoneUSD: bigint;
            rewardRico: bigint;
            timestamp: bigint;
          }[],
          bigint,
        ];

        return {
          records: result[0].map((r) => ({
            winner: r.winner,
            milestoneUSD: usd(r.milestoneUSD),
            rewardRico: fmt(r.rewardRico),
            timestamp: Number(r.timestamp),
          })),
          total: Number(result[1]),
        };
      } catch {
        return { records: [] as ThroneRecord[], total: 0 };
      }
    },
    [hubClient],
  );

  return {
    address,
    isConnected,
    isHubChain,
    loading,
    pendingAction,

    cashbackPercent: cashbackBps / 100,
    firstMilestoneUSD,
    milestoneStepUSD,
    throneRewardRico,

    globalStats,
    breakdown,
    hasUnsyncedVolume,
    canClaim,
    isPoolUnderfunded,
    poolShortfallRico,
    hasBackfillRoot,
    hasClaimedBackfill,

    justClaimed,
    dismissClaimPrompt: () => setJustClaimed(null),

    syncMyRewards,
    claimRewards,
    syncAndClaim,
    claimBackfill,
    fetchThroneRecords,
    refetchAll,
  };
};
