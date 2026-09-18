"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { useAccount, useChainId, usePublicClient, useReadContracts, useWriteContract } from "wagmi";
import {
  RICO_STAKING_ABI,
  RICO_STAKING_CONTRACT_ADDRESS,
  TOKEN_CONTRACT_ADDRESS,
  USDT_ABI,
  useReaderSummary,
} from "@rico-matrix/contracts";

// The live staking contract (BSC 0xE90b…8042). This hook drives the current
// staking page until RicoStakingV2 is deployed.
const HUB_CHAIN_ID = 56;
const ZERO = BigInt(0);
const MAX_UINT256 = BigInt("0x" + "f".repeat(64));
const SCAN_LIMIT = 24;

/** The old contract's plans. APY is stored as a whole percent on-chain. */
export const LEGACY_PLANS = [
  { days: 30, apyPercent: 5 },
  { days: 180, apyPercent: 35 },
  { days: 365, apyPercent: 110 },
] as const;

export type LegacyPosition = {
  index: number;
  amount: bigint;
  startTime: number;
  duration: number;
  apyPercent: number;
  bonus: bigint;
  isActive: boolean;
  pendingReward: bigint;
};

export type LegacyAction =
  | "approve"
  | "stake"
  | "fundRewardPool"
  | "pause"
  | "unpause"
  | "recoverToken"
  | "transferOwnership"
  | "renounceOwnership"
  | `unstake-${number}`
  | `restake-${number}`;

/** Reward the old contract pays at maturity: amount × APY% × term / year. */
export const legacyTermReward = (amount: bigint, apyPercent: number, durationSeconds: number) =>
  (amount * BigInt(apyPercent) * BigInt(durationSeconds)) / (BigInt(365 * 86_400) * BigInt(100));

/** The old contract's size bonus, as the previous page projected it. */
export const legacySizeBonus = (amount: bigint) => {
  const unit = BigInt(10) ** BigInt(18);
  if (amount >= BigInt(70_000) * unit) return (amount * BigInt(5)) / BigInt(100);
  if (amount >= BigInt(15_000) * unit) return amount / BigInt(100);
  return ZERO;
};

export const useLegacyStaking = () => {
  const { address, isConnected } = useAccount();
  const chainId = useChainId();
  const publicClient = usePublicClient({ chainId: HUB_CHAIN_ID });
  const { writeContractAsync } = useWriteContract();
  const reader = useReaderSummary(address);

  const [pending, setPending] = useState<LegacyAction | null>(null);
  // Tagged with the wallet they were read for, so a stale list is never shown
  // for a different wallet and "not loaded yet" is distinguishable from empty.
  const [loaded, setLoaded] = useState<{ owner: string; list: LegacyPosition[] } | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const staking = { address: RICO_STAKING_CONTRACT_ADDRESS, abi: RICO_STAKING_ABI, chainId: HUB_CHAIN_ID } as const;
  const token = { address: TOKEN_CONTRACT_ADDRESS, abi: USDT_ABI, chainId: HUB_CHAIN_ID } as const;

  const { data: globalData, refetch: refetchGlobal } = useReadContracts({
    contracts: [
      { ...staking, functionName: "owner" },
      { ...staking, functionName: "paused" },
      { ...staking, functionName: "MIN_STAKE_HOLDER" },
      { ...staking, functionName: "totalStaked" },
      { ...staking, functionName: "totalBurned" },
      { ...staking, functionName: "totalPenaltyDistributed" },
      { ...token, functionName: "balanceOf", args: [RICO_STAKING_CONTRACT_ADDRESS] },
    ],
    query: { refetchInterval: 60_000 },
  });

  const { data: userData, refetch: refetchUser } = useReadContracts({
    contracts: address
      ? [
          { ...staking, functionName: "totalStakedBy", args: [address] },
          { ...staking, functionName: "userKarma", args: [address] },
          { ...token, functionName: "balanceOf", args: [address] },
          { ...token, functionName: "allowance", args: [address, RICO_STAKING_CONTRACT_ADDRESS] },
        ]
      : [],
    query: { enabled: Boolean(address), refetchInterval: 30_000 },
  });

  const g = useMemo(() => (globalData ?? []) as ReadonlyArray<{ result?: unknown }>, [globalData]);
  const u = useMemo(() => (userData ?? []) as ReadonlyArray<{ result?: unknown }>, [userData]);
  const big = (v: unknown) => (typeof v === "bigint" ? v : ZERO);

  /**
   * `userStakes` is a public array getter with no length accessor, so the
   * positions are found by probing indices until reads stop returning data.
   */
  const loadPositions = useCallback(async () => {
    if (!publicClient || !address) return [];
    const found: LegacyPosition[] = [];
    let misses = 0;
    for (let index = 0; index < SCAN_LIMIT && misses < 3; index += 1) {
      try {
        const raw = (await publicClient.readContract({
          ...staking,
          functionName: "userStakes",
          args: [address, BigInt(index)],
        })) as readonly [bigint, bigint, bigint, bigint, bigint, bigint, boolean];
        const pendingReward = (await publicClient.readContract({
          ...staking,
          functionName: "getPendingLTB",
          args: [address, BigInt(index)],
        })) as bigint;

        if (raw[0] === ZERO && raw[1] === ZERO && raw[2] === ZERO && pendingReward === ZERO) {
          misses += 1;
          continue;
        }
        misses = 0;
        found.push({
          index,
          amount: raw[0],
          startTime: Number(raw[1]),
          duration: Number(raw[2]),
          apyPercent: Number(raw[3]),
          bonus: raw[4],
          isActive: raw[6],
          pendingReward,
        });
      } catch {
        misses += 1;
      }
    }
    return found;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [address, publicClient]);

  useEffect(() => {
    let cancelled = false;
    if (!address) return;
    loadPositions().then((found) => {
      if (!cancelled) setLoaded({ owner: address, list: found });
    });
    return () => {
      cancelled = true;
    };
  }, [address, loadPositions]);

  const refetch = useCallback(async () => {
    setRefreshing(true);
    try {
      const [, , found] = await Promise.all([refetchGlobal(), refetchUser(), loadPositions()]);
      if (address) setLoaded({ owner: address, list: found });
      await reader.refetch?.();
    } finally {
      setRefreshing(false);
    }
  }, [address, loadPositions, reader, refetchGlobal, refetchUser]);

  const current = loaded && address && loaded.owner === address ? loaded.list : null;

  const run = useCallback(
    async (action: LegacyAction, label: string, call: () => Promise<`0x${string}`>) => {
      if (!address) return void toast.error("Connect your wallet first.");
      if (chainId !== HUB_CHAIN_ID) return void toast.error("Switch your wallet to BNB Smart Chain.");
      if (!publicClient) return void toast.error("BSC client unavailable. Reconnect your wallet.");

      const id = `legacy-${action}`;
      setPending(action);
      try {
        toast.info(label, { id, description: "Confirm in your wallet." });
        const hash = await call();
        toast.loading("Transaction submitted", { id, description: `${hash.slice(0, 10)}…${hash.slice(-8)}` });
        const receipt = await publicClient.waitForTransactionReceipt({ hash, confirmations: 1 });
        if (receipt.status !== "success") throw new Error("Transaction reverted.");
        toast.success(`${label.replace(/…$/, "")} confirmed.`, { id });
        await refetch();
      } catch (error) {
        const short = (error as { shortMessage?: string })?.shortMessage;
        toast.error(short || (error instanceof Error ? error.message : "Transaction failed."), { id, duration: 8_000 });
      } finally {
        setPending(null);
      }
    },
    [address, chainId, publicClient, refetch],
  );

  const actions = {
    approve: () =>
      run("approve", "Approving RICO…", () =>
        writeContractAsync({ ...token, functionName: "approve", args: [RICO_STAKING_CONTRACT_ADDRESS, MAX_UINT256] }),
      ),
    stake: (amount: bigint, days: number) =>
      run("stake", "Opening position…", () =>
        writeContractAsync({ ...staking, functionName: "stake", args: [amount, BigInt(days * 86_400)] }),
      ),
    unstake: (index: number) =>
      run(`unstake-${index}`, "Unstaking…", () =>
        writeContractAsync({ ...staking, functionName: "unstake", args: [BigInt(index)] }),
      ),
    restake: (index: number, days: number) =>
      run(`restake-${index}`, "Restaking…", () =>
        writeContractAsync({ ...staking, functionName: "restake", args: [BigInt(index), BigInt(days * 86_400)] }),
      ),
    fundRewardPool: (amount: bigint) =>
      run("fundRewardPool", "Funding reward pool…", () =>
        writeContractAsync({ ...staking, functionName: "fundRewardPool", args: [amount] }),
      ),
    setPaused: (paused: boolean) =>
      run(paused ? "pause" : "unpause", paused ? "Pausing contract…" : "Unpausing contract…", () =>
        writeContractAsync({ ...staking, functionName: paused ? "pause" : "unpause" }),
      ),
    recoverToken: (tokenAddress: `0x${string}`, amount: bigint) =>
      run("recoverToken", "Recovering tokens…", () =>
        writeContractAsync({ ...staking, functionName: "recoverToken", args: [tokenAddress, amount] }),
      ),
    transferOwnership: (to: `0x${string}`) =>
      run("transferOwnership", "Transferring ownership…", () =>
        writeContractAsync({ ...staking, functionName: "transferOwnership", args: [to] }),
      ),
    renounceOwnership: () =>
      run("renounceOwnership", "Renouncing ownership…", () =>
        writeContractAsync({ ...staking, functionName: "renounceOwnership" }),
      ),
  };

  const owner = g[0]?.result as string | undefined;

  return {
    address,
    isConnected,
    isHubChain: chainId === HUB_CHAIN_ID,
    pending,
    positions: current ?? [],
    positionsLoading: refreshing || (Boolean(address) && current === null),

    isOwner: Boolean(address && owner && owner.toLowerCase() === address.toLowerCase()),
    owner,
    paused: Boolean(g[1]?.result),
    minStakeHolder: big(g[2]?.result),
    totalStaked: big(g[3]?.result),
    totalBurned: big(g[4]?.result),
    totalPenaltyDistributed: big(g[5]?.result),
    contractBalance: big(g[6]?.result),

    stakedByUser: big(u[0]?.result),
    karma: big(u[1]?.result),
    balance: big(u[2]?.result),
    allowance: big(u[3]?.result),

    reader: reader.summary,
    actions,
    refetch,
  };
};

export type LegacyStakingState = ReturnType<typeof useLegacyStaking>;
