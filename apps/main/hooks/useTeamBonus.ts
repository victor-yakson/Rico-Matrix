"use client";

import { useCallback, useMemo, useState } from "react";
import { formatUnits, type ContractFunctionParameters } from "viem";
import { toast } from "sonner";
import { useAccount, useChainId, usePublicClient, useReadContracts, useWriteContract } from "wagmi";

import { franchiseCareerVaultContract } from "@rico-matrix/contracts";

// TeamCareerBonusVault (v2.2). Ranks are reached with team volume ("points", 1 USD = 1 point)
// spread across direct legs: one leg counts for at most 60% of a target when it is the only leg,
// and 40% each once there are several. Users apply for a rank; the owner approves or rejects it.
// Approval only records the decision on-chain — the cash or physical reward is settled offline.

const HUB_CHAIN_ID = 56;
/** Hard ceiling on rank ids read, in case the owner configures more than the default 8. */
const MAX_RANKS_READ = 20;
const MAX_LEG_BPS = 4000;
const SINGLE_LEG_BPS = 6000;

export type RewardChoice = "CASH" | "PHYSICAL";
export type ClaimStatus = "NONE" | "PENDING" | "SETTLED" | "REJECTED";
const CLAIM_STATUS: ClaimStatus[] = ["NONE", "PENDING", "SETTLED", "REJECTED"];
const CHOICES: RewardChoice[] = ["CASH", "PHYSICAL"];

export type TeamRank = {
  id: number;
  targetUSD: string;
  usdtReward: string;
  ricoReward: string;
  active: boolean;
  /** This wallet's points that count toward the target after the per-leg cap. */
  qualifiedUSD: string;
  /** 0..1 progress toward the target. */
  progress: number;
  eligible: boolean;
  status: ClaimStatus;
  choice: RewardChoice;
  appliedAt: number;
  settledAt: number;
};

export type TeamLeg = {
  address: `0x${string}`;
  pointsUSD: string;
  /** Share of all points, 0..1. */
  share: number;
};

export type GenerationRow = { generation: number; licenses: number; volumeUSD: string };

const usd = (v?: bigint) => (v !== undefined ? formatUnits(v, 18) : "0");
const rico = usd;
const toNum = (v?: bigint) => (v !== undefined ? Number(v) : 0);

type DashboardStruct = {
  totalFranchiseSize: bigint;
  cumulativeVolumeUSD: bigint;
  userTotalPoints: bigint;
  directLegsCount: bigint;
  generations: readonly { generation: number; licensesCount: bigint; volumeUSD: bigint }[];
};

export const useTeamBonus = () => {
  const { address, isConnected } = useAccount();
  const chainId = useChainId();
  const hubClient = usePublicClient({ chainId: HUB_CHAIN_ID });
  const { writeContractAsync } = useWriteContract();
  const [pendingAction, setPendingAction] = useState<string | null>(null);
  const isHubChain = chainId === HUB_CHAIN_ID;

  const vault = useMemo(() => ({ ...franchiseCareerVaultContract, chainId: HUB_CHAIN_ID }) as const, []);

  // --- Global settings: pause flag, number of ranks, pools ---
  const { data: globalReads, refetch: refetchGlobal } = useReadContracts({
    contracts: [
      { ...vault, functionName: "careerPaused" },
      { ...vault, functionName: "maxRankId" },
      { ...vault, functionName: "teamBonusPool" },
      { ...vault, functionName: "careerBonusBps" },
    ],
    query: { refetchInterval: 60_000 },
  });
  const paused = Boolean(globalReads?.[0]?.result);
  const maxRankId = Math.min(Number(globalReads?.[1]?.result ?? 0), MAX_RANKS_READ);
  const teamBonusPoolUSD = usd(globalReads?.[2]?.result as bigint | undefined);
  const careerBonusBps = Number(globalReads?.[3]?.result ?? 0);
  const rankIds = useMemo(() => Array.from({ length: maxRankId }, (_, i) => i + 1), [maxRankId]);

  // --- Rank ladder ---
  const { data: rankReads, refetch: refetchRanks } = useReadContracts({
    contracts: rankIds.map((id) => ({ ...vault, functionName: "rankTiers", args: [id] })) as readonly ContractFunctionParameters[],
    query: { enabled: rankIds.length > 0 },
  });

  // --- This wallet: dashboard, legs, claim records and qualified points per rank ---
  const targets = useMemo(
    () =>
      rankIds.map((_, i) => {
        const r = rankReads?.[i]?.result as readonly [bigint, bigint, bigint, boolean] | undefined;
        return r?.[0] ?? BigInt(0);
      }),
    [rankIds, rankReads],
  );

  const { data: userReads, refetch: refetchUser } = useReadContracts({
    contracts: address
      ? [
          { ...vault, functionName: "getCareerDashboard", args: [address] },
          { ...vault, functionName: "getUserLegData", args: [address] },
          ...rankIds.map((id) => ({ ...vault, functionName: "claims", args: [address, id] })),
          ...rankIds.map((_, i) => ({ ...vault, functionName: "getQualifiedPoints", args: [address, targets[i]] })),
        ] as readonly ContractFunctionParameters[]
      : [],
    query: { enabled: Boolean(address) && rankIds.length > 0 && rankReads !== undefined },
  });

  const dashboard = userReads?.[0]?.result as DashboardStruct | undefined;
  const legData = userReads?.[1]?.result as readonly [readonly `0x${string}`[], readonly bigint[]] | undefined;

  const totalPoints = dashboard?.userTotalPoints ?? BigInt(0);

  const legs: TeamLeg[] = useMemo(() => {
    if (!legData) return [];
    const [addrs, pts] = legData;
    const total = pts.reduce((a, b) => a + b, BigInt(0));
    return addrs
      .map((a, i) => ({
        address: a,
        pointsUSD: usd(pts[i]),
        share: total > BigInt(0) ? Number((pts[i] * BigInt(10_000)) / total) / 10_000 : 0,
      }))
      .sort((x, y) => Number(y.pointsUSD) - Number(x.pointsUSD));
  }, [legData]);

  const ranks: TeamRank[] = useMemo(
    () =>
      rankIds.map((id, i) => {
        const r = rankReads?.[i]?.result as readonly [bigint, bigint, bigint, boolean] | undefined;
        const claim = userReads?.[2 + i]?.result as readonly [number, number, bigint, bigint] | undefined;
        const q = userReads?.[2 + rankIds.length + i]?.result as readonly [bigint, boolean] | undefined;
        const target = r?.[0] ?? BigInt(0);
        const qualified = q?.[0] ?? BigInt(0);
        return {
          id,
          targetUSD: usd(target),
          usdtReward: usd(r?.[1]),
          ricoReward: rico(r?.[2]),
          active: Boolean(r?.[3]),
          qualifiedUSD: usd(qualified),
          progress: target > BigInt(0) ? Math.min(1, Number((qualified * BigInt(10_000)) / target) / 10_000) : 0,
          eligible: Boolean(q?.[1]),
          status: CLAIM_STATUS[Number(claim?.[1] ?? 0)] ?? "NONE",
          choice: CHOICES[Number(claim?.[0] ?? 0)] ?? "CASH",
          appliedAt: toNum(claim?.[2]),
          settledAt: toNum(claim?.[3]),
        };
      }),
    [rankIds, rankReads, userReads],
  );

  /** The next active rank this wallet has not been paid for. */
  const nextRank = ranks.find((r) => r.active && r.status !== "SETTLED") ?? null;

  /** How much of the next target each leg may contribute, in USD. */
  const legCapUSD = useMemo(() => {
    if (!nextRank) return "0";
    const bps = legs.length <= 1 ? SINGLE_LEG_BPS : MAX_LEG_BPS;
    return String((Number(nextRank.targetUSD) * bps) / 10_000);
  }, [nextRank, legs.length]);

  const generations: GenerationRow[] = useMemo(
    () =>
      (dashboard?.generations ?? []).map((g) => ({
        generation: Number(g.generation),
        licenses: Number(g.licensesCount),
        volumeUSD: usd(g.volumeUSD),
      })),
    [dashboard],
  );

  const refetchAll = useCallback(async () => {
    await Promise.all([refetchGlobal(), refetchRanks(), refetchUser()]);
  }, [refetchGlobal, refetchRanks, refetchUser]);

  const applyForRank = useCallback(
    async (rankId: number, choice: RewardChoice) => {
      const toastId = `team-bonus-apply-${rankId}`;
      try {
        if (!address) throw new Error("Connect your wallet to continue.");
        if (!isHubChain) throw new Error("Switch to BNB Smart Chain to apply.");
        if (!hubClient) throw new Error("BSC client unavailable. Reconnect your wallet.");

        setPendingAction(toastId);
        toast.info(`Applying for rank ${rankId}`, { id: toastId, description: "Confirm in your wallet.", duration: 10_000 });
        const hash = await writeContractAsync({
          ...vault,
          functionName: "applyForMilestone",
          args: [rankId, choice === "CASH" ? 0 : 1],
        });
        toast.loading("Application submitted", { id: toastId, description: `${hash.slice(0, 10)}...${hash.slice(-8)}` });
        const receipt = await hubClient.waitForTransactionReceipt({ hash, confirmations: 1 });
        if (receipt.status !== "success") throw new Error("Transaction reverted.");
        toast.success(`Rank ${rankId} application received`, {
          id: toastId,
          description: "The team reviews applications and settles approved rewards with you directly.",
          duration: 8_000,
        });
        await refetchAll();
        return hash;
      } catch (error) {
        const message = error instanceof Error ? error.message : "Something went wrong.";
        const revertName = (error as { shortMessage?: string })?.shortMessage;
        toast.error(revertName || message, { id: toastId, duration: 8_000 });
        return null;
      } finally {
        setPendingAction(null);
      }
    },
    [address, hubClient, isHubChain, refetchAll, vault, writeContractAsync],
  );

  return {
    address,
    isConnected,
    isHubChain,
    paused,
    careerBonusBps,
    teamBonusPoolUSD,
    totalPointsUSD: usd(totalPoints),
    teamSize: Number(dashboard?.totalFranchiseSize ?? 0),
    teamVolumeUSD: usd(dashboard?.cumulativeVolumeUSD),
    legs,
    legCapUSD,
    generations,
    ranks,
    nextRank,
    pendingAction,
    applyForRank,
    refetchAll,
  };
};

export type TeamBonusState = ReturnType<typeof useTeamBonus>;
