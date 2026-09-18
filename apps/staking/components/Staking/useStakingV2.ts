"use client";

import { useCallback, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  useAccount,
  useChainId,
  usePublicClient,
  useReadContracts,
  useWriteContract,
} from "wagmi";
import {
  RICO_STAKING_V2_ABI,
  RICO_STAKING_V2_ADDRESS,
  RICO_TOKEN_V2_ADDRESS,
  USDT_ABI,
} from "@rico-matrix/contracts";

import { DEFAULT_CLAIM_INTERVAL, type RawStake, type StakePosition } from "./stakingMath";

// The staking contract lives on BSC only. Reads pin the chain so a wallet
// sitting on another network still sees its real positions.
const HUB_CHAIN_ID = 56;
const ZERO = BigInt(0);

export type StakingPlan = { duration: number; apyBps: number };

export type StakingAction =
  | "approve"
  | "stake"
  | "claimAll"
  | "claimOwed"
  | `claim-${number}`
  | `unstake-${number}`
  | `restake-${number}`;

type RawStakeStruct = {
  amount: bigint;
  startTime: bigint | number;
  duration: bigint | number;
  accruedUntil: bigint | number;
  lastClaimAt: bigint | number;
  apyBps: bigint;
  bonusBps: bigint;
  isActive: boolean;
  legacyTerms: boolean;
};

const toRaw = (s: RawStakeStruct): RawStake => ({
  amount: s.amount,
  startTime: Number(s.startTime),
  duration: Number(s.duration),
  accruedUntil: Number(s.accruedUntil),
  lastClaimAt: Number(s.lastClaimAt),
  apyBps: Number(s.apyBps),
  bonusBps: Number(s.bonusBps),
  isActive: s.isActive,
  legacyTerms: s.legacyTerms,
});

/**
 * Everything the new staking dashboard reads and sends, against
 * RicoStakingV2. Portfolio maths is done client-side from the raw positions
 * (see stakingMath.ts), so the whole portfolio costs one read.
 */
export const useStakingV2 = () => {
  const { address, isConnected } = useAccount();
  const chainId = useChainId();
  const publicClient = usePublicClient({ chainId: HUB_CHAIN_ID });
  const { writeContractAsync } = useWriteContract();
  const [pending, setPending] = useState<StakingAction | null>(null);

  const staking = { address: RICO_STAKING_V2_ADDRESS, abi: RICO_STAKING_V2_ABI, chainId: HUB_CHAIN_ID } as const;
  const token = { address: RICO_TOKEN_V2_ADDRESS, abi: USDT_ABI, chainId: HUB_CHAIN_ID } as const;

  // --- contract-wide ------------------------------------------------
  const { data: globalData, refetch: refetchGlobal } = useReadContracts({
    contracts: [
      { ...staking, functionName: "getTiers" },
      { ...staking, functionName: "CLAIM_INTERVAL" },
      { ...staking, functionName: "totalStaked" },
      { ...staking, functionName: "rewardPool" },
      { ...staking, functionName: "minStake" },
      { ...staking, functionName: "paused" },
    ],
    query: { refetchInterval: 60_000 },
  });

  // --- this wallet --------------------------------------------------
  const { data: userData, refetch: refetchUser, isLoading } = useReadContracts({
    contracts: address
      ? [
          { ...staking, functionName: "getStakes", args: [address] },
          { ...staking, functionName: "owedRewards", args: [address] },
          { ...staking, functionName: "userKarma", args: [address] },
          { ...token, functionName: "balanceOf", args: [address] },
          { ...token, functionName: "allowance", args: [address, RICO_STAKING_V2_ADDRESS] },
        ]
      : [],
    query: { enabled: Boolean(address), refetchInterval: 30_000 },
  });

  const g = useMemo(() => (globalData ?? []) as ReadonlyArray<{ result?: unknown }>, [globalData]);
  const u = useMemo(() => (userData ?? []) as ReadonlyArray<{ result?: unknown }>, [userData]);

  const plans: StakingPlan[] = useMemo(() => {
    const tiers = g[0]?.result as readonly [readonly bigint[], readonly bigint[]] | undefined;
    if (!tiers) return [];
    return tiers[0].map((d, i) => ({ duration: Number(d), apyBps: Number(tiers[1][i]) }));
  }, [g]);

  const positions: StakePosition[] = useMemo(() => {
    const raw = (u[0]?.result as readonly RawStakeStruct[] | undefined) ?? [];
    return raw.map((s, index) => ({ ...toRaw(s), index }));
  }, [u]);

  const claimInterval = Number((g[1]?.result as bigint | undefined) ?? BigInt(DEFAULT_CLAIM_INTERVAL));

  const refetch = useCallback(async () => {
    await Promise.all([refetchGlobal(), refetchUser()]);
  }, [refetchGlobal, refetchUser]);

  /**
   * Shared wrapper for every write: chain guard, receipt wait, refetch, and a
   * readable error. Custom-error names (StillLocked, ClaimTooSoon…) come
   * through viem's shortMessage.
   */
  const run = useCallback(
    async (action: StakingAction, label: string, call: () => Promise<`0x${string}`>) => {
      if (!address) {
        toast.error("Connect your wallet first.");
        return false;
      }
      if (chainId !== HUB_CHAIN_ID) {
        toast.error("Switch your wallet to BNB Smart Chain.");
        return false;
      }
      if (!publicClient) {
        toast.error("BSC client unavailable. Reconnect your wallet.");
        return false;
      }

      const id = `staking-${action}`;
      setPending(action);
      try {
        toast.info(label, { id, description: "Confirm in your wallet." });
        const hash = await call();
        toast.loading("Transaction submitted", { id, description: `${hash.slice(0, 10)}…${hash.slice(-8)}` });

        const receipt = await publicClient.waitForTransactionReceipt({ hash, confirmations: 1 });
        if (receipt.status !== "success") throw new Error("Transaction reverted.");

        toast.success(`${label.replace(/…$/, "")} confirmed.`, { id });
        await refetch();
        return true;
      } catch (error) {
        const short = (error as { shortMessage?: string })?.shortMessage;
        toast.error(short || (error instanceof Error ? error.message : "Transaction failed."), {
          id,
          duration: 8_000,
        });
        return false;
      } finally {
        setPending(null);
      }
    },
    [address, chainId, publicClient, refetch],
  );

  const actions = {
    approve: (amount: bigint) =>
      run("approve", "Approving RICO…", () =>
        writeContractAsync({ ...token, functionName: "approve", args: [RICO_STAKING_V2_ADDRESS, amount] }),
      ),
    stake: (amount: bigint, duration: number) =>
      run("stake", "Opening position…", () =>
        writeContractAsync({ ...staking, functionName: "stake", args: [amount, BigInt(duration)] }),
      ),
    claim: (index: number) =>
      run(`claim-${index}`, "Claiming reward…", () =>
        writeContractAsync({ ...staking, functionName: "claimRewards", args: [BigInt(index)] }),
      ),
    claimAll: () =>
      run("claimAll", "Claiming all rewards…", () =>
        writeContractAsync({ ...staking, functionName: "claimAllRewards" }),
      ),
    claimOwed: () =>
      run("claimOwed", "Collecting owed rewards…", () =>
        writeContractAsync({ ...staking, functionName: "claimOwed" }),
      ),
    unstake: (index: number) =>
      run(`unstake-${index}`, "Withdrawing position…", () =>
        writeContractAsync({ ...staking, functionName: "unstake", args: [BigInt(index)] }),
      ),
    restake: (index: number, duration: number) =>
      run(`restake-${index}`, "Rolling over position…", () =>
        writeContractAsync({ ...staking, functionName: "restake", args: [BigInt(index), BigInt(duration)] }),
      ),
  };

  return {
    address,
    isConnected,
    isHubChain: chainId === HUB_CHAIN_ID,
    isLoading,
    pending,

    plans,
    positions,
    claimInterval,
    totalStaked: (g[2]?.result as bigint | undefined) ?? ZERO,
    rewardPool: (g[3]?.result as bigint | undefined) ?? ZERO,
    minStake: (g[4]?.result as bigint | undefined) ?? ZERO,
    paused: Boolean(g[5]?.result),

    owedRewards: (u[1]?.result as bigint | undefined) ?? ZERO,
    karma: (u[2]?.result as bigint | undefined) ?? ZERO,
    balance: (u[3]?.result as bigint | undefined) ?? ZERO,
    allowance: (u[4]?.result as bigint | undefined) ?? ZERO,

    actions,
    refetch,
  };
};

export type StakingV2State = ReturnType<typeof useStakingV2>;
