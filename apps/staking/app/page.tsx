'use client';

import { Header } from '@/components/Navigation/AppHeader';
import { LoadingSpinner } from '@rico-matrix/ui';
import {
  ricoStakingContract,
  TOKEN_CONTRACT_ADDRESS,
  USDT_ABI,
  getRicoTokenAddress,
  useReaderSummary,
} from '@rico-matrix/contracts';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { formatUnits, parseUnits } from 'viem';
import {
  useAccount,
  useChainId,
  usePublicClient,
  useReadContract,
  useWriteContract,
} from 'wagmi';
import { toast } from 'sonner';
import { motion } from 'framer-motion';
import { StatTile } from '@rico-matrix/ui';
import { ProgressBar } from '@rico-matrix/ui';

type StakeRecord = {
  index: number;
  amount: bigint;
  startTime: bigint;
  duration: bigint;
  apy: bigint;
  bonus: bigint;
  rewardDebt: bigint;
  isActive: boolean;
  pendingReward: bigint;
};

const MAX_UINT256 = BigInt(
  '0xffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff'
);
const ZERO = BigInt(0);
const TEN_THOUSAND = BigInt(10000);
const DAY_IN_SECONDS = 86400;
const STAKE_SCAN_LIMIT = 24;
const PRESET_DURATIONS = [
  { label: '30 Days', days: 30, apy: '5% APY', apyRate: BigInt(5) },
  { label: '180 Days', days: 180, apy: '35% APY', apyRate: BigInt(35) },
  { label: '365 Days', days: 365, apy: '110% APY', apyRate: BigInt(110) },
] as const;
const ALLOWED_STAKE_DAYS: ReadonlySet<number> = new Set(
  PRESET_DURATIONS.map((option) => option.days)
);
const WHITEPAPER_URL = 'https://rico-token.gitbook.io/rico';

const formatTokenAmount = (value?: bigint | null, fractionDigits = 2) => {
  if (typeof value !== 'bigint') return '--';
  const parsed = Number(formatUnits(value, 18));
  if (!Number.isFinite(parsed)) return '--';
  return parsed.toLocaleString(undefined, {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: Math.max(fractionDigits, 4),
  });
};

const toDisplayNumber = (value?: bigint | null) => {
  if (typeof value !== 'bigint') return 0;
  const parsed = Number(formatUnits(value, 18));
  return Number.isFinite(parsed) ? parsed : 0;
};

const formatPercent = (value?: bigint | null) => {
  if (typeof value !== 'bigint') return '--';
  return `${value.toString()}%`;
};

const shortAddress = (value?: string | null) => {
  if (!value) return '--';
  if (value.length <= 12) return value;
  return `${value.slice(0, 6)}...${value.slice(-4)}`;
};

const formatDateTime = (timestamp?: bigint | null) => {
  if (typeof timestamp !== 'bigint' || timestamp <= ZERO) return '--';
  return new Date(Number(timestamp) * 1000).toLocaleString();
};

const formatDuration = (duration?: bigint | null) => {
  if (typeof duration !== 'bigint' || duration <= ZERO) return '--';
  const days = Number(duration) / DAY_IN_SECONDS;
  if (days >= 365 && days % 365 === 0) {
    return `${days / 365} year${days / 365 > 1 ? 's' : ''}`;
  }
  return `${days.toLocaleString()} day${days === 1 ? '' : 's'}`;
};

const formatTimeLeft = (startTime?: bigint | null, duration?: bigint | null) => {
  if (typeof startTime !== 'bigint' || typeof duration !== 'bigint') return '--';
  const unlockAt = startTime + duration;
  const now = BigInt(Math.floor(Date.now() / 1000));
  if (unlockAt <= now) return 'Unlocked';
  const remaining = Number(unlockAt - now);
  const days = Math.floor(remaining / DAY_IN_SECONDS);
  const hours = Math.floor((remaining % DAY_IN_SECONDS) / 3600);
  return `${days}d ${hours}h left`;
};

const getProgress = (startTime?: bigint | null, duration?: bigint | null) => {
  if (typeof startTime !== 'bigint' || typeof duration !== 'bigint' || duration <= ZERO) {
    return 0;
  }
  const now = BigInt(Math.floor(Date.now() / 1000));
  const elapsed = now > startTime ? now - startTime : ZERO;
  const ratio = Number((elapsed * TEN_THOUSAND) / duration) / 100;
  return Math.max(0, Math.min(100, ratio));
};

const getCooldownText = (lastClaim?: bigint | null, cooldown?: bigint | null) => {
  if (typeof lastClaim !== 'bigint' || typeof cooldown !== 'bigint' || cooldown <= ZERO) {
    return 'No cooldown data';
  }
  const readyAt = lastClaim + cooldown;
  const now = BigInt(Math.floor(Date.now() / 1000));
  if (lastClaim === ZERO || readyAt <= now) return 'Claim available now';
  const remaining = Number(readyAt - now);
  const hours = Math.floor(remaining / 3600);
  const minutes = Math.floor((remaining % 3600) / 60);
  return `Ready in ${hours}h ${minutes}m`;
};

const ReadinessItem = ({ ok, label }: { ok: boolean; label: string }) => (
  <div
    className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-sm transition-colors ${
      ok
        ? 'border-[rgba(241,210,133,0.28)] bg-[rgba(241,210,133,0.08)] text-rico-gold'
        : 'border-red-400/30 bg-red-500/10 text-red-100'
    }`}
  >
    <span
      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${
        ok ? 'bg-rico-gold/20' : 'bg-red-400/20'
      }`}
    >
      {ok ? (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" className="h-3 w-3">
          <path d="M5 13l4 4L19 7" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      ) : (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" className="h-3 w-3">
          <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )}
    </span>
    <span>{label}</span>
  </div>
);

const SectionCard = ({
  id,
  title,
  description,
  children,
}: {
  id?: string;
  title: string;
  description: string;
  children: React.ReactNode;
}) => (
  <section
    id={id}
    className="theme-panel p-5 md:p-6 lg:p-7"
  >
    <div className="mb-5">
      <h2 className="text-xl font-semibold text-rico-text">{title}</h2>
      <p className="mt-1 text-sm text-rico-muted">{description}</p>
    </div>
    {children}
  </section>
);

export default function RICOStatsPage() {
  const t = useTranslations("RicoPage");
  const copy = {
    hero: t.raw("hero") as Record<string, string>,
    nav: t.raw("nav") as Record<string, string>,
    summary: t.raw("summary") as Record<string, string>,
    sections: t.raw("sections") as Record<string, string>,
    labels: t.raw("labels") as Record<string, string>,
    actions: t.raw("actions") as Record<string, string>,
    inputs: t.raw("inputs") as Record<string, string>,
  };
  const { address } = useAccount();
  const chainId = useChainId();
  const publicClient = usePublicClient();
  const { writeContractAsync } = useWriteContract();
  const rewardTokenAddress = getRicoTokenAddress(chainId);
  const {
    summary: readerSummary,
    isLoading: loading,
    refetch: refetchReaderSummary,
  } = useReaderSummary(address);

  const [isRefreshing, setIsRefreshing] = useState(false);
  const [stakeAmount, setStakeAmount] = useState('');
  const [stakeDurationDays, setStakeDurationDays] = useState('365');
  const [fundAmount, setFundAmount] = useState('');
  const [recoverTokenAddress, setRecoverTokenAddress] = useState('');
  const [recoverTokenAmount, setRecoverTokenAmount] = useState('');
  const [recoverTokenDecimals, setRecoverTokenDecimals] = useState('18');
  const [newOwner, setNewOwner] = useState('');
  const [restakeDurations, setRestakeDurations] = useState<Record<number, string>>({});
  const [activeAction, setActiveAction] = useState<string | null>(null);
  const [isAddingToken, setIsAddingToken] = useState(false);
  const [stakes, setStakes] = useState<StakeRecord[]>([]);
  const [stakesLoading, setStakesLoading] = useState(false);

  const { data: ricoTokenAddress, refetch: refetchRicoToken } = useReadContract({
    ...ricoStakingContract,
    functionName: 'ricoToken',
  });
  const effectiveRicoTokenAddress =
    (ricoTokenAddress as `0x${string}` | undefined) ||
    rewardTokenAddress ||
    TOKEN_CONTRACT_ADDRESS;
  const { data: owner, refetch: refetchOwner } = useReadContract({
    ...ricoStakingContract,
    functionName: 'owner',
  });
  const { data: paused, refetch: refetchPaused } = useReadContract({
    ...ricoStakingContract,
    functionName: 'paused',
  });
  const { data: minStakeHolder, refetch: refetchMinStakeHolder } = useReadContract({
    ...ricoStakingContract,
    functionName: 'MIN_STAKE_HOLDER',
  });
  const { data: totalStaked, refetch: refetchTotalStaked } = useReadContract({
    ...ricoStakingContract,
    functionName: 'totalStaked',
  });
  const { data: totalBurned, refetch: refetchTotalBurned } = useReadContract({
    ...ricoStakingContract,
    functionName: 'totalBurned',
  });
  const { data: totalPenaltyDistributed, refetch: refetchTotalPenaltyDistributed } = useReadContract({
    ...ricoStakingContract,
    functionName: 'totalPenaltyDistributed',
  });
  const { data: accRewardPerShare, refetch: refetchAccRewardPerShare } = useReadContract({
    ...ricoStakingContract,
    functionName: 'accRewardPerShare',
  });
  const { data: totalStakedByUser, refetch: refetchTotalStakedByUser } = useReadContract({
    ...ricoStakingContract,
    functionName: 'totalStakedBy',
    args: address ? [address] : undefined,
    query: { enabled: Boolean(address) },
  });
  const { data: userKarma, refetch: refetchUserKarma } = useReadContract({
    ...ricoStakingContract,
    functionName: 'userKarma',
    args: address ? [address] : undefined,
    query: { enabled: Boolean(address) },
  });

  const { data: ricoBalance, refetch: refetchRicoBalance } = useReadContract({
    address: effectiveRicoTokenAddress,
    abi: USDT_ABI,
    functionName: 'balanceOf',
    args: address && effectiveRicoTokenAddress ? [address] : undefined,
    query: { enabled: Boolean(address && effectiveRicoTokenAddress) },
  });
  const { data: ricoAllowance, refetch: refetchRicoAllowance } = useReadContract({
    address: effectiveRicoTokenAddress,
    abi: USDT_ABI,
    functionName: 'allowance',
    args: address && effectiveRicoTokenAddress ? [address, ricoStakingContract.address] : undefined,
    query: { enabled: Boolean(address && effectiveRicoTokenAddress) },
  });
  const { data: rewardPoolBalance, refetch: refetchRewardPoolBalance } = useReadContract({
    address: effectiveRicoTokenAddress,
    abi: USDT_ABI,
    functionName: 'balanceOf',
    args: effectiveRicoTokenAddress ? [ricoStakingContract.address] : undefined,
    query: { enabled: Boolean(effectiveRicoTokenAddress) },
  });

  const ricoBalanceValue = typeof ricoBalance === 'bigint' ? ricoBalance : undefined;
  const ricoAllowanceValue = typeof ricoAllowance === 'bigint' ? ricoAllowance : undefined;
  const totalStakedByUserValue = typeof totalStakedByUser === 'bigint' ? totalStakedByUser : undefined;
  const userKarmaValue = typeof userKarma === 'bigint' ? userKarma : undefined;
  const rewardPoolBalanceValue = typeof rewardPoolBalance === 'bigint' ? rewardPoolBalance : undefined;
  const accRewardPerShareValue = typeof accRewardPerShare === 'bigint' ? accRewardPerShare : undefined;
  const minStakeHolderValue = typeof minStakeHolder === 'bigint' ? minStakeHolder : undefined;
  const totalStakedValue = typeof totalStaked === 'bigint' ? totalStaked : undefined;
  const totalBurnedValue = typeof totalBurned === 'bigint' ? totalBurned : undefined;
  const totalPenaltyDistributedValue = typeof totalPenaltyDistributed === 'bigint' ? totalPenaltyDistributed : undefined;
  const personalDistributionPercentage = readerSummary.exists && parseFloat(readerSummary.ricoShouldHave) > 0
    ? (parseFloat(readerSummary.ricoSent) / parseFloat(readerSummary.ricoShouldHave)) * 100
    : 0;
  const activeStakeCount = stakes.filter((stake) => stake.isActive).length;
  const totalPendingReward = stakes.reduce((sum, stake) => sum + stake.pendingReward, ZERO);

  const isOwner = useMemo(() => {
    if (!address || typeof owner !== 'string') return false;
    return owner.toLowerCase() === address.toLowerCase();
  }, [address, owner]);

  const parsedStakeAmount = useMemo(() => {
    try {
      return stakeAmount ? parseUnits(stakeAmount, 18) : ZERO;
    } catch {
      return ZERO;
    }
  }, [stakeAmount]);
  const selectedStakePlan = useMemo(
    () => PRESET_DURATIONS.find((option) => option.days === Number(stakeDurationDays)) ?? PRESET_DURATIONS[2],
    [stakeDurationDays]
  );
  const stakeProjection = useMemo(() => {
    if (parsedStakeAmount <= ZERO) {
      return {
        principal: ZERO,
        reward: ZERO,
        bonus: ZERO,
        total: ZERO,
      };
    }

    const durationSeconds = BigInt(selectedStakePlan.days * DAY_IN_SECONDS);
    const reward =
      (parsedStakeAmount * selectedStakePlan.apyRate * durationSeconds) /
      (BigInt(365 * DAY_IN_SECONDS) * BigInt(100));

    let bonus = ZERO;
    const tokenUnit = BigInt(10) ** BigInt(18);
    if (parsedStakeAmount >= BigInt(70000) * tokenUnit) {
      bonus = (parsedStakeAmount * BigInt(5)) / BigInt(100);
    } else if (parsedStakeAmount >= BigInt(15000) * tokenUnit) {
      bonus = parsedStakeAmount / BigInt(100);
    }

    return {
      principal: parsedStakeAmount,
      reward,
      bonus,
      total: parsedStakeAmount + reward + bonus,
    };
  }, [parsedStakeAmount, selectedStakePlan]);

  const hasAllowance = typeof ricoAllowanceValue === 'bigint' && ricoAllowanceValue >= parsedStakeAmount;
  const hasBalance = typeof ricoBalanceValue === 'bigint' && ricoBalanceValue >= parsedStakeAmount;
  const walletTokenAddress = useMemo(() => effectiveRicoTokenAddress, [effectiveRicoTokenAddress]);
  const tokenImportImage = useMemo(() => {
    if (typeof window === 'undefined') return undefined;
    return `${window.location.origin}/logo.png`;
  }, []);

  const loadStakes = useCallback(async () => {
    if (!publicClient || !address) {
      setStakes([]);
      return;
    }

    setStakesLoading(true);
    try {
      const collected: StakeRecord[] = [];
      let consecutiveFailures = 0;

      for (let index = 0; index < STAKE_SCAN_LIMIT; index += 1) {
        try {
          const rawStake = await publicClient.readContract({
            ...ricoStakingContract,
            functionName: 'userStakes',
            args: [address, BigInt(index)],
          });
          const tuple = rawStake as [bigint, bigint, bigint, bigint, bigint, bigint, boolean];
          const pendingReward = (await publicClient.readContract({
            ...ricoStakingContract,
            functionName: 'getPendingLTB',
            args: [address, BigInt(index)],
          })) as bigint;

          const record: StakeRecord = {
            index,
            amount: tuple[0] ?? ZERO,
            startTime: tuple[1] ?? ZERO,
            duration: tuple[2] ?? ZERO,
            apy: tuple[3] ?? ZERO,
            bonus: tuple[4] ?? ZERO,
            rewardDebt: tuple[5] ?? ZERO,
            isActive: Boolean(tuple[6]),
            pendingReward,
          };

          const hasData =
            record.amount > ZERO ||
            record.duration > ZERO ||
            record.startTime > ZERO ||
            record.pendingReward > ZERO;

          if (hasData) {
            collected.push(record);
            consecutiveFailures = 0;
          } else {
            consecutiveFailures += 1;
          }
        } catch {
          consecutiveFailures += 1;
        }

        if (consecutiveFailures >= 3 && index >= 2) break;
      }

      setStakes(collected);
    } finally {
      setStakesLoading(false);
    }
  }, [address, publicClient]);

  const refreshAll = useCallback(async (showToast = false) => {
    setIsRefreshing(true);
    try {
      await Promise.all([
        refetchReaderSummary(),
        refetchRicoToken(),
        refetchOwner(),
        refetchPaused(),
        refetchMinStakeHolder(),
        refetchTotalStaked(),
        refetchTotalBurned(),
        refetchTotalPenaltyDistributed(),
        refetchAccRewardPerShare(),
        refetchTotalStakedByUser(),
        refetchUserKarma(),
        refetchRicoBalance(),
        refetchRicoAllowance(),
        refetchRewardPoolBalance(),
      ]);
      await loadStakes();
      if (showToast) {
        toast.success('RICO dashboard refreshed.');
      }
    } finally {
      setIsRefreshing(false);
    }
  }, [
    loadStakes,
    refetchAccRewardPerShare,
    refetchReaderSummary,
    refetchMinStakeHolder,
    refetchOwner,
    refetchPaused,
    refetchRewardPoolBalance,
    refetchRicoAllowance,
    refetchRicoBalance,
    refetchRicoToken,
    refetchTotalBurned,
    refetchTotalPenaltyDistributed,
    refetchTotalStaked,
    refetchTotalStakedByUser,
    refetchUserKarma,
  ]);

  useEffect(() => {
    if (!address) {
      setStakes([]);
      return;
    }

    void refreshAll(false);
  }, [address]);

  const runWrite = async (
    actionKey: string,
    successMessage: string,
    config: Parameters<typeof writeContractAsync>[0]
  ) => {
    if (!publicClient) {
      toast.error('Public client unavailable.');
      return;
    }
    setActiveAction(actionKey);
    try {
      const hash = await writeContractAsync(config);
      toast.success(`${successMessage} submitted.`);
      await publicClient.waitForTransactionReceipt({ hash, confirmations: 1 });
      await refreshAll(false);
      toast.success(successMessage);
    } catch (error: any) {
      toast.error(error?.shortMessage || error?.message || `${successMessage} failed.`);
    } finally {
      setActiveAction(null);
    }
  };

  const handleApprove = async () => {
    if (!effectiveRicoTokenAddress) return toast.error('RICO token unavailable.');
    await runWrite('approve', 'Allowance updated', {
      address: effectiveRicoTokenAddress,
      abi: USDT_ABI,
      functionName: 'approve',
      args: [ricoStakingContract.address, MAX_UINT256],
    });
  };

  const handleStake = async () => {
    const durationDays = Number(stakeDurationDays);
    if (!stakeAmount || parsedStakeAmount <= ZERO) {
      toast.error('Enter a valid stake amount.');
      return;
    }
    if (!Number.isFinite(durationDays) || !ALLOWED_STAKE_DAYS.has(durationDays)) {
      toast.error('Choose one of the available staking plans.');
      return;
    }
    if (!hasBalance) {
      toast.error('Insufficient RICO balance.');
      return;
    }
    if (!hasAllowance) {
      toast.error('Approve RICO before staking.');
      return;
    }

    await runWrite('stake', 'Stake created successfully', {
      ...ricoStakingContract,
      functionName: 'stake',
      args: [parsedStakeAmount, BigInt(durationDays * DAY_IN_SECONDS)],
    });
  };

  const handleUnstake = async (index: number) => {
    await runWrite(`unstake-${index}`, 'Stake unstaked successfully', {
      ...ricoStakingContract,
      functionName: 'unstake',
      args: [BigInt(index)],
    });
  };

  const handleRestake = async (index: number) => {
    const durationDays = Number(restakeDurations[index] || '0');
    if (!Number.isFinite(durationDays) || !ALLOWED_STAKE_DAYS.has(durationDays)) {
      toast.error('Choose one of the available staking plans.');
      return;
    }
    await runWrite(`restake-${index}`, 'Stake restaked successfully', {
      ...ricoStakingContract,
      functionName: 'restake',
      args: [BigInt(index), BigInt(durationDays * DAY_IN_SECONDS)],
    });
  };

  const handleFundRewardPool = async () => {
    const amount = fundAmount ? parseUnits(fundAmount, 18) : ZERO;
    if (amount <= ZERO) {
      toast.error('Enter a valid funding amount.');
      return;
    }
    await runWrite('fundRewardPool', 'Reward pool funded successfully', {
      ...ricoStakingContract,
      functionName: 'fundRewardPool',
      args: [amount],
    });
  };

  const handlePause = async (shouldPause: boolean) => {
    await runWrite(shouldPause ? 'pause' : 'unpause', shouldPause ? 'Contract paused' : 'Contract unpaused', {
      ...ricoStakingContract,
      functionName: shouldPause ? 'pause' : 'unpause',
    });
  };

  const handleRecoverToken = async () => {
    const decimals = Number(recoverTokenDecimals);
    const amount = recoverTokenAmount ? parseUnits(recoverTokenAmount, decimals) : ZERO;
    if (!/^0x[a-fA-F0-9]{40}$/.test(recoverTokenAddress)) {
      toast.error('Enter a valid token address.');
      return;
    }
    if (!Number.isInteger(decimals) || decimals < 0 || decimals > 36 || amount <= ZERO) {
      toast.error('Enter a valid recovery amount and decimals.');
      return;
    }

    await runWrite('recoverToken', 'Token recovered successfully', {
      ...ricoStakingContract,
      functionName: 'recoverToken',
      args: [recoverTokenAddress as `0x${string}`, amount],
    });
  };

  const handleTransferOwnership = async () => {
    if (!/^0x[a-fA-F0-9]{40}$/.test(newOwner)) {
      toast.error('Enter a valid new owner address.');
      return;
    }
    await runWrite('transferOwnership', 'Ownership transferred successfully', {
      ...ricoStakingContract,
      functionName: 'transferOwnership',
      args: [newOwner as `0x${string}`],
    });
  };

  const handleRenounceOwnership = async () => {
    await runWrite('renounceOwnership', 'Ownership renounced successfully', {
      ...ricoStakingContract,
      functionName: 'renounceOwnership',
    });
  };

  const handleCopyTokenAddress = useCallback(async () => {
    if (!walletTokenAddress) {
      toast.error('RICO token address unavailable.');
      return;
    }

    try {
      await navigator.clipboard.writeText(walletTokenAddress);
      toast.success('RICO token address copied.');
    } catch {
      toast.error('Unable to copy token address.');
    }
  }, [walletTokenAddress]);

  const handleAddTokenToWallet = useCallback(async () => {
    if (!walletTokenAddress) {
      toast.error('RICO token address unavailable.');
      return;
    }

    if (typeof window === 'undefined') {
      toast.error('Wallet integration unavailable.');
      return;
    }

    const walletProvider = (
      window as Window & {
        ethereum?: { request: (args: { method: string; params?: unknown }) => Promise<unknown> };
      }
    ).ethereum;

    if (!walletProvider) {
      toast.error('No compatible wallet detected.');
      return;
    }

    setIsAddingToken(true);
    try {
      const wasAdded = await walletProvider.request({
        method: 'wallet_watchAsset',
        params: {
          type: 'ERC20',
          options: {
            address: walletTokenAddress,
            symbol: 'RICO',
            decimals: 18,
            image: tokenImportImage,
          },
        },
      });

      if (wasAdded) {
        toast.success('RICO token added to wallet.');
      } else {
        toast.error('Wallet rejected the token import.');
      }
    } catch (error: any) {
      toast.error(error?.shortMessage || error?.message || 'Unable to add token to wallet.');
    } finally {
      setIsAddingToken(false);
    }
  }, [tokenImportImage, walletTokenAddress]);

  if (loading && !readerSummary.exists) {
    return (
      <>
        <Header />
        <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center">
          <LoadingSpinner />
        </div>
      </>
    );
  }

  return (
    <>
      <Header />
      <div className="theme-shell theme-page-shell">
        <div className="theme-container px-4 sm:px-6 lg:px-8">
          <motion.section
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
            className="theme-panel p-6 md:p-8 lg:p-10"
          >
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="max-w-3xl">
                <p className="theme-kicker">{copy.hero.kicker}</p>
                <h1 className="theme-title theme-title-accent mt-3 md:text-5xl">
                  {copy.hero.title}
                </h1>
                <p className="theme-copy mt-3 text-sm md:text-base">
                  {copy.hero.description}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {(isRefreshing || stakesLoading) && (
                  <span className="theme-chip theme-chip--gold inline-flex items-center gap-2 px-4 py-2 text-[11px] uppercase tracking-[0.16em]">
                    <span className="h-2 w-2 animate-pulse rounded-full bg-rico-gold" />
                    Syncing protocol data
                  </span>
                )}
                <a
                  href={WHITEPAPER_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="theme-button-ghost px-4 py-2 text-xs uppercase tracking-[0.18em]"
                >
                  {copy.actions.readWhitepaper}
                </a>
                <button
                  type="button"
                  onClick={() => void refreshAll(true)}
                  disabled={isRefreshing || activeAction !== null}
                  className="theme-button-secondary px-4 py-2 text-xs uppercase tracking-[0.18em] disabled:opacity-50"
                >
                  {isRefreshing ? copy.nav.refreshing : copy.nav.refresh}
                </button>
              </div>
            </div>
          </motion.section>

          {/* Your Position — personal snapshot only; protocol-wide numbers live in their own section below. */}
          <div className="mt-6 grid gap-4 md:grid-cols-3">
            <StatTile
              label={copy.summary.walletRico}
              value={toDisplayNumber(ricoBalanceValue)}
              accent="gold"
              icon={
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="h-5 w-5">
                  <rect x="3" y="6" width="18" height="13" rx="2.5" strokeLinejoin="round" />
                  <path d="M3 10h18" strokeLinecap="round" />
                  <circle cx="16.5" cy="14.5" r="1" fill="currentColor" stroke="none" />
                </svg>
              }
              sublabel={`${copy.summary.allowance} ${formatTokenAmount(ricoAllowanceValue)}`}
            />
            <StatTile
              label={copy.summary.yourStaked}
              value={toDisplayNumber(totalStakedByUserValue)}
              accent="emerald"
              icon={
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="h-5 w-5">
                  <rect x="5" y="10.5" width="14" height="9.5" rx="2.5" strokeLinejoin="round" />
                  <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" strokeLinecap="round" />
                  <circle cx="12" cy="15" r="1.3" fill="currentColor" stroke="none" />
                </svg>
              }
              sublabel={`${copy.summary.karma} ${formatTokenAmount(userKarmaValue)}`}
            />
            <StatTile
              label="Pending Rewards"
              value={toDisplayNumber(totalPendingReward)}
              decimals={4}
              accent="sky"
              icon={
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="h-5 w-5">
                  <path d="M7 4h10v4a5 5 0 0 1-10 0V4Z" strokeLinejoin="round" />
                  <path d="M7 5.5H4a3 3 0 0 0 3 3M17 5.5h3a3 3 0 0 1-3 3" strokeLinecap="round" />
                  <path d="M12 13v3M9 20h6M9.5 20c0-2 .8-3 2.5-3.5 1.7.5 2.5 1.5 2.5 3.5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              }
              sublabel={`${activeStakeCount} active position${activeStakeCount === 1 ? '' : 's'}`}
            />
          </div>

          {/* New Stake — a single top-to-bottom flow: amount, then lock period, then
              a readiness checklist that resolves into one CTA (approve or stake).
              The live payout receipt sits beside it instead of being buried behind
              a "Step 3" label, so the number updates as you type. */}
          <div className="mt-6">
            <SectionCard
              id="staking"
              title={copy.sections.stakeTitle}
              description={copy.sections.stakeDescription}
            >
              <div className="grid gap-6 xl:grid-cols-[1.2fr_1fr]">
                <div className="space-y-5">
                  <label className="block">
                    <span className="text-xs uppercase tracking-[0.16em] text-rico-muted">{copy.inputs.amountRico}</span>
                    <input
                      value={stakeAmount}
                      onChange={(event) => setStakeAmount(event.target.value)}
                      placeholder="1000"
                      inputMode="decimal"
                      className="mt-1.5 w-full theme-input text-2xl font-semibold"
                    />
                    <p className="mt-2 text-xs text-rico-muted">
                      Minimum stake is {formatTokenAmount(minStakeHolderValue)} RICO. Stakes of 15,000+ earn a
                      1% bonus, 70,000+ earn a 5% bonus.
                    </p>
                  </label>

                  <div>
                    <p className="text-xs uppercase tracking-[0.16em] text-rico-muted">Lock Period</p>
                    <div className="mt-2 grid gap-3 sm:grid-cols-3">
                      {PRESET_DURATIONS.map((plan) => {
                        const isSelected = plan.days === Number(stakeDurationDays);
                        return (
                          <button
                            type="button"
                            key={plan.days}
                            onClick={() => setStakeDurationDays(String(plan.days))}
                            className={`rounded-2xl border px-4 py-3 text-left transition-all duration-200 ${
                              isSelected
                                ? 'border-[rgba(241,210,133,0.45)] bg-[linear-gradient(160deg,rgba(241,210,133,0.14),rgba(241,210,133,0.03))] shadow-[0_10px_28px_rgba(0,0,0,0.3),0_0_0_1px_rgba(241,210,133,0.16)]'
                                : 'border-white/10 bg-black/30 hover:-translate-y-0.5 hover:border-[rgba(241,210,133,0.24)] hover:bg-white/[0.03]'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="text-left">
                                <p className="text-base font-semibold text-rico-text">{plan.label}</p>
                                <p className="mt-1 text-sm text-rico-gold">{plan.apy}</p>
                              </div>
                              <span
                                className={`mt-1 inline-flex h-3 w-3 shrink-0 rounded-full transition-colors ${
                                  isSelected ? 'bg-rico-gold shadow-[0_0_12px_rgba(241,210,133,0.7)]' : 'bg-slate-600'
                                }`}
                              />
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-3">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <ReadinessItem
                        ok={hasBalance}
                        label={hasBalance ? copy.labels.sufficientBalance : copy.labels.insufficientBalance}
                      />
                      <ReadinessItem
                        ok={hasAllowance}
                        label={hasAllowance ? copy.labels.allowanceReady : copy.labels.approvalRequired}
                      />
                    </div>

                    {!hasAllowance ? (
                      <button
                        type="button"
                        onClick={() => void handleApprove()}
                        disabled={activeAction === 'approve' || !address || !effectiveRicoTokenAddress}
                        className="w-full theme-button-primary text-sm disabled:opacity-50"
                      >
                        {activeAction === 'approve' ? copy.actions.approving : copy.actions.approveRico}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void handleStake()}
                        disabled={activeAction === 'stake' || !address || paused === true}
                        className="w-full theme-button-primary text-sm disabled:opacity-50"
                      >
                        {activeAction === 'stake' ? copy.actions.staking : copy.actions.createStake}
                      </button>
                    )}
                  </div>
                </div>

                <div className="theme-panel-soft h-fit p-4 sm:p-5">
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-sm font-semibold text-rico-text">Estimated Payout</p>
                    <span className="theme-chip theme-chip--gold text-[11px] uppercase tracking-[0.14em]">
                      {selectedStakePlan.apy}
                    </span>
                  </div>

                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    <div className="theme-card-compact">
                      <p className="text-xs uppercase tracking-[0.16em] text-rico-muted">Principal</p>
                      <p className="mt-1 text-lg font-semibold text-rico-text">
                        {formatTokenAmount(stakeProjection.principal)}
                      </p>
                    </div>
                    <div className="theme-card-compact">
                      <p className="text-xs uppercase tracking-[0.16em] text-rico-muted">Plan</p>
                      <p className="mt-1 text-lg font-semibold text-rico-text">
                        {selectedStakePlan.label}
                      </p>
                    </div>
                    <div className="theme-card-compact">
                      <p className="text-xs uppercase tracking-[0.16em] text-rico-muted">APY Reward</p>
                      <p className="mt-1 text-lg font-semibold text-rico-gold">
                        {formatTokenAmount(stakeProjection.reward)}
                      </p>
                    </div>
                    <div className="theme-card-compact">
                      <p className="text-xs uppercase tracking-[0.16em] text-rico-muted">Bonus</p>
                      <p className="mt-1 text-lg font-semibold text-rico-gold">
                        {formatTokenAmount(stakeProjection.bonus)}
                      </p>
                    </div>
                  </div>

                  <div className="theme-card-compact mt-3 border-[rgba(241,210,133,0.22)]">
                    <p className="text-xs uppercase tracking-[0.16em] text-rico-muted">Total At Maturity</p>
                    <p className="mt-1 text-2xl font-semibold text-rico-gold">
                      {formatTokenAmount(stakeProjection.total)} RICO
                    </p>
                    <p className="mt-2 text-xs text-rico-muted">
                      Includes principal, plan reward, and stake-size bonus. Excludes penalty-pool distributions.
                    </p>
                  </div>
                </div>
              </div>
            </SectionCard>
          </div>

          {/* Your Stake Positions — its own full-width section, no longer sharing
              a card with the staking form above. */}
          <div className="mt-6">
            <SectionCard
              id="positions"
              title={copy.sections.positionsTitle}
              description={copy.sections.positionsDescription}
            >
              {stakesLoading ? (
                  <div className="flex justify-center py-10">
                    <LoadingSpinner />
                  </div>
                ) : stakes.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-slate-700 bg-slate-900/50 p-8 text-center text-sm text-rico-muted">
                    {copy.labels.noPositions}
                  </div>
                ) : (
                  <div className="space-y-4">
                    {stakes.map((stake, stakeIndex) => {
                      const progress = getProgress(stake.startTime, stake.duration);
                      const restakeValue = restakeDurations[stake.index] || '365';
                      return (
                        <motion.article
                          key={stake.index}
                          initial={{ opacity: 0, y: 14 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.3, delay: Math.min(stakeIndex, 8) * 0.05 }}
                          className="theme-card transition-all duration-200 hover:-translate-y-0.5 hover:border-[rgba(241,210,133,0.3)] hover:shadow-[0_24px_60px_rgba(0,0,0,0.4)]"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-4">
                            <div>
                              <p className="text-xs uppercase tracking-[0.16em] text-rico-gold/80">Stake #{stake.index}</p>
                              <h3 className="mt-1 text-xl font-semibold text-rico-text">{formatTokenAmount(stake.amount)} RICO</h3>
                              <p className="mt-1 text-sm text-rico-muted">
                                Started {formatDateTime(stake.startTime)} • Duration {formatDuration(stake.duration)}
                              </p>
                            </div>
                            <span className={`theme-chip text-[11px] uppercase tracking-[0.16em] ${stake.isActive ? 'theme-chip--gold' : ''}`}>
                              {stake.isActive ? copy.labels.active : copy.labels.closed}
                            </span>
                          </div>

                          <div className="mt-5 grid gap-3 md:grid-cols-4">
                            <div className="theme-card-compact">
                              <p className="text-xs uppercase tracking-[0.16em] text-rico-muted">{copy.labels.pendingReward}</p>
                              <p className="mt-1 text-lg font-semibold text-rico-text">{formatTokenAmount(stake.pendingReward, 4)}</p>
                            </div>
                            <div className="theme-card-compact">
                              <p className="text-xs uppercase tracking-[0.16em] text-rico-muted">APY</p>
                              <p className="mt-1 text-lg font-semibold text-rico-text">{formatPercent(stake.apy)}</p>
                            </div>
                            <div className="theme-card-compact">
                              <p className="text-xs uppercase tracking-[0.16em] text-rico-muted">{copy.labels.bonus}</p>
                              <p className="mt-1 text-lg font-semibold text-rico-text">{formatTokenAmount(stake.bonus, 4)}</p>
                            </div>
                            <div className="theme-card-compact">
                              <p className="text-xs uppercase tracking-[0.16em] text-rico-muted">{copy.labels.unlockStatus}</p>
                              <p className="mt-1 text-lg font-semibold text-rico-text">{formatTimeLeft(stake.startTime, stake.duration)}</p>
                            </div>
                          </div>

                          <div className="mt-5 theme-panel-soft p-4">
                            <ProgressBar
                              label={copy.labels.progress}
                              valueLabel={`${progress.toFixed(1)}%`}
                              percent={progress}
                            />
                          </div>

                          <div className="mt-5 grid gap-3 lg:grid-cols-[1fr_auto_auto]">
                            <div className="flex items-center gap-2">
                              <select
                                value={restakeValue}
                                onChange={(event) =>
                                  setRestakeDurations((current) => ({
                                    ...current,
                                    [stake.index]: event.target.value,
                                  }))
                                }
                                className="w-full theme-input text-sm"
                              >
                                {PRESET_DURATIONS.map((option) => (
                                  <option key={option.days} value={option.days}>
                                    {copy.actions.restake} {option.apy} - {option.label}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <button
                              type="button"
                              onClick={() => void handleRestake(stake.index)}
                              disabled={activeAction === `restake-${stake.index}` || !stake.isActive || paused === true}
                              className="theme-button-secondary px-4 py-2.5 text-sm disabled:opacity-50"
                            >
                              {activeAction === `restake-${stake.index}` ? copy.actions.restaking : copy.actions.restake}
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleUnstake(stake.index)}
                              disabled={activeAction === `unstake-${stake.index}` || !stake.isActive || paused === true}
                              className="theme-button-secondary px-4 py-2.5 text-sm disabled:opacity-50"
                            >
                              {activeAction === `unstake-${stake.index}` ? copy.actions.unstaking : copy.actions.unstake}
                            </button>
                          </div>
                        </motion.article>
                      );
                    })}
                  </div>
                )}
              </SectionCard>
          </div>

          {/* Protocol Overview — every contract-wide fact lives here now, instead
              of being split across the hero tiles, a "Protocol Rules" card, and a
              separate "Protocol Totals" sidebar (which used to show Total Staked
              twice). */}
          <div className="mt-6">
            <SectionCard
              id="protocol"
              title={copy.sections.totalsTitle}
              description={copy.sections.totalsDescription}
            >
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <StatTile
                  label={copy.labels.totalStaked}
                  value={toDisplayNumber(totalStakedValue)}
                  accent="gold"
                  icon={
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="h-5 w-5">
                      <path d="M5 19V10M12 19V5M19 19v-6" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  }
                />
                <StatTile
                  label={copy.summary.rewardPool}
                  value={toDisplayNumber(rewardPoolBalanceValue)}
                  accent="sky"
                  icon={
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="h-5 w-5">
                      <ellipse cx="12" cy="6" rx="8" ry="3" />
                      <path d="M4 6v12c0 1.66 3.58 3 8 3s8-1.34 8-3V6" />
                      <path d="M4 12c0 1.66 3.58 3 8 3s8-1.34 8-3" />
                    </svg>
                  }
                  sublabel={`${copy.summary.accShare} ${formatTokenAmount(accRewardPerShareValue, 4)}`}
                />
                <StatTile
                  label={copy.labels.totalBurned}
                  value={toDisplayNumber(totalBurnedValue)}
                  accent="rose"
                  icon={
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="h-5 w-5">
                      <path d="M12 21c4 0 6.5-2.5 6.5-6 0-2.5-1.5-4-2.5-5.5.3 2-1 3-1.5 2 1-3-1-5.5-3-7 .5 2.5-1 4-2.5 6-1 1.3-1.5 2.7-1.5 4.5 0 3.5 2.5 6 4.5 6Z" strokeLinejoin="round" />
                    </svg>
                  }
                />
                <StatTile
                  label={copy.labels.penaltyDistributed}
                  value={toDisplayNumber(totalPenaltyDistributedValue)}
                  accent="slate"
                  icon={
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="h-5 w-5">
                      <circle cx="6" cy="6" r="2" />
                      <circle cx="6" cy="18" r="2" />
                      <circle cx="18" cy="12" r="2" />
                      <path d="M7.7 7.1L16.3 11.1M7.7 16.9L16.3 12.9" strokeLinecap="round" />
                    </svg>
                  }
                />
              </div>

              <p className="mt-6 text-xs uppercase tracking-[0.16em] text-rico-muted">{copy.labels.protocolRules}</p>
              <div className="mt-3 grid gap-3 sm:grid-cols-3">
                <div className="theme-card-compact">
                  <p className="text-xs uppercase tracking-[0.16em] text-rico-muted">{copy.labels.minimumHolder}</p>
                  <p className="mt-1 text-lg font-semibold text-rico-text">{formatTokenAmount(minStakeHolderValue)}</p>
                </div>
                <div className="theme-card-compact">
                  <p className="text-xs uppercase tracking-[0.16em] text-rico-muted">{copy.labels.paused}</p>
                  <p className="mt-1 text-lg font-semibold text-rico-text">{paused ? copy.labels.yes : copy.labels.no}</p>
                </div>
                <div className="theme-card-compact">
                  <p className="text-xs uppercase tracking-[0.16em] text-rico-muted">RICO Token</p>
                  <p className="mt-1 text-sm font-semibold text-rico-text">{shortAddress(effectiveRicoTokenAddress)}</p>
                </div>
              </div>
            </SectionCard>
          </div>

          {/* Token Tools — one action (add RICO to your wallet), with the manual-
              import details it depends on grouped alongside it. Previously this
              split the address/symbol/decimals into three separate tiles that
              duplicated the "RICO Token" fact already shown in Protocol Overview,
              showed the address a second time inside the CTA card, and had a
              "Copy Address" button in two different places — down to one address
              readout with one copy action next to it. */}
          <div className="mt-6">
            <SectionCard
              id="token-tools"
              title={copy.nav.tokenTools}
              description={copy.sections.tokenToolsDescription}
            >
              <div className="grid gap-5 lg:grid-cols-[1fr_1.1fr]">
                <div className="theme-panel border-[rgba(241,210,133,0.22)] p-5">
                  <p className="text-xs uppercase tracking-[0.16em] text-rico-gold/80">{copy.labels.walletSupport}</p>
                  <h3 className="mt-2 text-xl font-semibold text-rico-text">{copy.actions.addToken}</h3>
                  <p className="mt-2 text-sm text-rico-muted">
                    One click for MetaMask, Trust Wallet, or Coinbase Wallet — or copy the details alongside to add it manually.
                  </p>
                  <button
                    type="button"
                    onClick={() => void handleAddTokenToWallet()}
                    disabled={isAddingToken || !walletTokenAddress}
                    className="mt-4 w-full theme-button-primary text-sm disabled:opacity-50"
                  >
                    {isAddingToken ? copy.actions.addingToken : copy.actions.addToken}
                  </button>
                </div>

                <div className="theme-panel-soft space-y-3 p-5">
                  <p className="text-xs uppercase tracking-[0.16em] text-rico-muted">{copy.labels.manualImport}</p>
                  <div className="theme-card-compact flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs uppercase tracking-[0.16em] text-rico-muted">{copy.labels.tokenAddress}</p>
                      <p className="mt-1 break-all text-sm font-medium text-rico-text">{walletTokenAddress ?? '--'}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleCopyTokenAddress()}
                      disabled={!walletTokenAddress}
                      className="theme-button-secondary shrink-0 px-3 py-2 text-xs disabled:opacity-50"
                    >
                      {copy.actions.copyTokenAddress}
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="theme-card-compact">
                      <p className="text-xs uppercase tracking-[0.16em] text-rico-muted">{copy.labels.tokenSymbol}</p>
                      <p className="mt-1 text-lg font-semibold text-rico-text">RICO</p>
                    </div>
                    <div className="theme-card-compact">
                      <p className="text-xs uppercase tracking-[0.16em] text-rico-muted">{copy.labels.tokenDecimals}</p>
                      <p className="mt-1 text-lg font-semibold text-rico-text">18</p>
                    </div>
                  </div>
                </div>
              </div>
            </SectionCard>
          </div>

          {/* Legacy Farming Snapshot — kept for continuity with the pre-staking
              matrix rewards, but visually demoted (soft panel, "Legacy" tag) since
              it isn't part of the staking flow itself. */}
          {readerSummary.exists ? (
            <div className="mt-6">
              <section className="theme-panel-soft p-5 md:p-6">
                <div className="mb-4 flex flex-wrap items-center gap-3">
                  <span className="theme-chip text-[10px] uppercase tracking-[0.18em]">Legacy</span>
                  <div>
                    <h2 className="text-lg font-semibold text-rico-text">{copy.sections.portfolioTitle}</h2>
                    <p className="text-sm text-rico-muted">{copy.sections.portfolioDescription}</p>
                  </div>
                </div>
                <div className="grid gap-4 md:grid-cols-3">
                  <StatTile
                    label="Your Earned"
                    value={parseFloat(readerSummary.ricoShouldHave || '0')}
                    suffix=" RICO"
                    accent="gold"
                  />
                  <StatTile
                    label="Your Sent"
                    value={parseFloat(readerSummary.ricoSent || '0')}
                    suffix=" RICO"
                    accent="gold"
                  />
                  <StatTile
                    label="Your Distribution"
                    value={personalDistributionPercentage}
                    suffix="%"
                    accent="gold"
                  />
                </div>
              </section>
            </div>
          ) : null}

          {/* Owner Controls — a clearly restricted zone at the very bottom of the
              page, not blended into the regular sidebar. Only the contract owner
              ever sees this section. */}
          {isOwner ? (
            <div className="mt-6">
              <section className="relative overflow-hidden rounded-[var(--radius-2xl)] border border-dashed border-[rgba(217,131,116,0.32)] bg-[linear-gradient(160deg,rgba(217,131,116,0.05),rgba(5,7,12,0.97))] p-5 shadow-[var(--shadow-strong)] md:p-6 lg:p-7">
                <div className="mb-5 flex flex-wrap items-center gap-3">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-red-400/30 bg-red-500/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-red-200">
                    Owner Only
                  </span>
                  <div>
                    <h2 className="text-xl font-semibold text-rico-text">{copy.sections.ownerTitle}</h2>
                    <p className="text-sm text-rico-muted">{copy.sections.ownerDescription}</p>
                  </div>
                </div>

                <div className="theme-panel-soft mb-5 p-4">
                  <p className="text-xs uppercase tracking-[0.16em] text-rico-muted">{copy.labels.contractOwner}</p>
                  <p className="mt-1 text-sm font-semibold text-rico-text">{shortAddress(owner as string | undefined)}</p>
                </div>

                <div className="grid gap-5 lg:grid-cols-2">
                  <div className="space-y-4">
                    <div className="theme-panel-soft space-y-3 p-4">
                      <h3 className="text-sm font-semibold text-rico-text">{copy.inputs.fundRewardPool}</h3>
                      <input
                        value={fundAmount}
                        onChange={(event) => setFundAmount(event.target.value)}
                        placeholder="10000"
                        className="w-full theme-input text-sm"
                      />
                      <button
                        type="button"
                        onClick={() => void handleFundRewardPool()}
                        disabled={activeAction === 'fundRewardPool'}
                        className="w-full theme-button-secondary px-4 py-2.5 text-sm disabled:opacity-50"
                      >
                        {activeAction === 'fundRewardPool' ? copy.actions.funding : copy.actions.fundRewardPool}
                      </button>
                    </div>

                    <div className="theme-panel-soft grid gap-3 p-4 sm:grid-cols-2">
                      <button
                        type="button"
                        onClick={() => void handlePause(true)}
                        disabled={activeAction === 'pause' || paused === true}
                        className="rounded-2xl border border-red-400/40 bg-red-500/10 px-4 py-2.5 text-sm font-semibold text-red-100 shadow-[0_14px_34px_rgba(220,38,38,0.12)] transition hover:-translate-y-0.5 hover:bg-red-500/20 disabled:opacity-50 disabled:hover:translate-y-0"
                      >
                        {copy.actions.pauseContract}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handlePause(false)}
                        disabled={activeAction === 'unpause' || paused === false}
                        className="theme-button-secondary px-4 py-2.5 text-sm disabled:opacity-50"
                      >
                        {copy.actions.unpauseContract}
                      </button>
                    </div>
                  </div>

                  <div className="space-y-4">
                    <div className="theme-panel-soft space-y-3 p-4">
                      <h3 className="text-sm font-semibold text-rico-text">{copy.labels.recoverToken}</h3>
                      <input
                        value={recoverTokenAddress}
                        onChange={(event) => setRecoverTokenAddress(event.target.value)}
                        placeholder={copy.inputs.tokenAddress}
                        className="w-full theme-input text-sm"
                      />
                      <div className="grid gap-3 sm:grid-cols-2">
                        <input
                          value={recoverTokenAmount}
                          onChange={(event) => setRecoverTokenAmount(event.target.value)}
                          placeholder={copy.inputs.amount}
                          className="w-full theme-input text-sm"
                        />
                        <input
                          value={recoverTokenDecimals}
                          onChange={(event) => setRecoverTokenDecimals(event.target.value)}
                          placeholder={copy.inputs.decimals}
                          className="w-full theme-input text-sm"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleRecoverToken()}
                        disabled={activeAction === 'recoverToken'}
                        className="w-full theme-button-secondary px-4 py-2.5 text-sm disabled:opacity-50"
                      >
                        {activeAction === 'recoverToken' ? copy.actions.recovering : copy.actions.recoverToken}
                      </button>
                    </div>

                    <div className="theme-panel-soft space-y-3 p-4">
                      <h3 className="text-sm font-semibold text-rico-text">{copy.labels.ownership}</h3>
                      <input
                        value={newOwner}
                        onChange={(event) => setNewOwner(event.target.value)}
                        placeholder={copy.inputs.newOwnerAddress}
                        className="w-full theme-input text-sm"
                      />
                      <div className="grid gap-3 sm:grid-cols-2">
                        <button
                          type="button"
                          onClick={() => void handleTransferOwnership()}
                          disabled={activeAction === 'transferOwnership'}
                          className="theme-button-secondary px-4 py-2.5 text-sm disabled:opacity-50"
                        >
                          {copy.actions.transferOwnership}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleRenounceOwnership()}
                          disabled={activeAction === 'renounceOwnership'}
                          className="rounded-2xl border border-red-400/40 bg-red-500/10 px-4 py-2.5 text-sm font-semibold text-red-100 shadow-[0_14px_34px_rgba(220,38,38,0.12)] transition hover:-translate-y-0.5 hover:bg-red-500/20 disabled:opacity-50 disabled:hover:translate-y-0"
                        >
                          {copy.actions.renounceOwnership}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </section>
            </div>
          ) : null}
        </div>
      </div>
    </>
  );
}
