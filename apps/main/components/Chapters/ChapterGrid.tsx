"use client";

import {
  useQuantuMatrix,
  notifyTelegramContractAlert,
  isRegistrationUpgradeBlocked,
  REGISTRATION_UPGRADE_DISABLED_MESSAGE,
} from "../../hooks/useQuantuMatrix";
import { ChapterCard } from "./ChapterCard";
import {
  CHAPTER_NAMES,
  FRANCHISE_DEFAULT_REFERRER_ADDRESS,
  USDT_ABI,
} from "@rico-matrix/contracts";
import { useEffect, useMemo, useState } from "react";
import { formatUnits, parseUnits } from "viem";
import { toast } from "sonner";
import {
  useAccount,
  usePublicClient,
  useWriteContract,
} from "wagmi";
import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { motion } from "framer-motion";

type MatrixChapterState = {
  blocked?: boolean;
};

type FeeBreakdown = {
  totalUsd: string;
  tokenAmount: string;
};

const WALLET_CONFIRM_TIMEOUT_MS = 45000;
// Default referrer for users without a referral link (the hook falls back to the root if needed).
const FALLBACK_REFERRER = FRANCHISE_DEFAULT_REFERRER_ADDRESS;
const REFERRAL_STORAGE_KEY = "quantumatrix_referral_address";
const READER_NOT_REGISTERED_SELECTOR = "0x78b41a79";
const OUT_OF_SEQUENCE_SELECTOR = "0xbbd8e55a";
const INVALID_AMOUNT_SELECTOR = "0x2c5211c6";
const TOKEN_NOT_SUPPORTED_SELECTOR = "0x3dd1b305";

const toBigIntSafe = (value: unknown): bigint => {
  try {
    if (value === null || value === undefined || value === "") return BigInt(0);
    return BigInt(String(value));
  } catch {
    return BigInt(0);
  }
};

const rawAmountFrom18 = (amount: bigint, decimals: number) => {
  if (decimals === 18) return amount;
  if (decimals < 18) return amount / BigInt(10 ** (18 - decimals));
  return amount * BigInt(10 ** (decimals - 18));
};

const withWalletConfirmTimeout = async <T,>(request: Promise<T>): Promise<T> => {
  let timeoutId: ReturnType<typeof setTimeout> | undefined;

  try {
    return await Promise.race([
      request,
      new Promise<never>((_, reject) => {
        timeoutId = setTimeout(() => {
          reject(
            new Error(
              "Wallet confirmation did not open. Please reopen your wallet and try again.",
            ),
          );
        }, WALLET_CONFIRM_TIMEOUT_MS);
      }),
    ]);
  } finally {
    if (timeoutId) {
      clearTimeout(timeoutId);
    }
  }
};

const formatTxError = (error: unknown, fallback: string) => {
  const message =
    (error as { shortMessage?: string; message?: string })?.shortMessage ||
    (error as { message?: string })?.message ||
    fallback;

  if (message.includes("execution reverted")) {
    if (message.includes(READER_NOT_REGISTERED_SELECTOR)) {
      return "Register your account first before buying later packages.";
    }
    if (message.includes(OUT_OF_SEQUENCE_SELECTOR)) {
      return "Buy the next package in sequence first.";
    }
    if (message.includes(INVALID_AMOUNT_SELECTOR)) {
      return "The contract rejected the amount for this purchase.";
    }
    if (message.includes(TOKEN_NOT_SUPPORTED_SELECTOR)) {
      return "That payment token is not supported on the selected route.";
    }
    if (message.includes("LicenseNotRegistered")) {
      return "Register your Computer License before buying later packages.";
    }
    if (message.includes("TierOutOfSequence")) {
      return "Buy the next package tier in sequence first.";
    }
    if (message.includes("PackageAlreadyActive")) {
      return "That package is already active on your license.";
    }
    if (message.includes("OutOfSequence")) {
      return "Buy the next package in sequence first.";
    }
    if (message.includes("PreviousChapterRequired")) {
      return "You need to buy the next package in sequence.";
    }
    if (message.includes("ChapterAlreadyUnlocked")) {
      return "That package is already unlocked on your account.";
    }
    if (message.includes("InvalidBatch")) {
      return "Choose a valid continuous package range.";
    }
    if (message.includes("TokenNotSupported")) {
      return "That payment token is not supported on the selected route.";
    }
    if (message.includes("InvalidAmount")) {
      return "The contract rejected the amount for this purchase.";
    }
  }

  if (message.includes("User rejected") || message.includes("denied")) {
    return "You cancelled the wallet request before it was confirmed.";
  }

  if (message.includes("insufficient funds")) {
    return "Your wallet does not have enough native gas for this transaction.";
  }

  if (message.includes("insufficient")) {
    return "Your wallet does not have enough balance or allowance for this transaction.";
  }

  if (message.toLowerCase().includes("could not validate this purchase quickly enough")) {
    return "The wallet browser did not finish validating the purchase. Reopen the wallet browser and try again.";
  }

  return message;
};

function ToggleSwitch({
  checked,
  onChange,
  disabled,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative h-6 w-11 shrink-0 rounded-full transition disabled:cursor-not-allowed disabled:opacity-40 ${
        checked ? "bg-gradient-to-r from-yellow-400 to-amber-500" : "bg-slate-700"
      }`}
    >
      <span
        className={`absolute top-0.5 h-5 w-5 rounded-full bg-slate-950 transition-transform ${
          checked ? "translate-x-5" : "translate-x-0.5"
        }`}
      />
    </button>
  );
}

const usdFrom18 = (value: bigint | string) => {
  try {
    const n = Number(formatUnits(BigInt(String(value || "0")), 18));
    return n.toLocaleString(undefined, { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });
  } catch {
    return "0";
  }
};

/** 12 segments: owned (gold), next (outlined), locked (dark). */
function ProgressSegments({ unlocked }: { unlocked: number }) {
  return (
    <div className="flex gap-1" aria-hidden="true">
      {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => (
        <span
          key={n}
          className={`h-1.5 flex-1 rounded-full transition-colors ${
            n <= unlocked
              ? "bg-gradient-to-r from-yellow-300 to-amber-500 shadow-[0_0_8px_rgba(250,204,21,0.45)]"
              : n === unlocked + 1
                ? "bg-yellow-400/25 ring-1 ring-yellow-400/60"
                : "bg-slate-800"
          }`}
        />
      ))}
    </div>
  );
}

/** Track progress tile; doubles as the track switcher. */
function TrackTile({
  icon,
  name,
  subtitle,
  unlocked,
  nextPrice,
  active,
  onSelect,
}: {
  icon: string;
  name: string;
  subtitle: string;
  unlocked: number;
  nextPrice: string;
  active: boolean;
  onSelect: () => void;
}) {
  const done = unlocked >= 12;
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={active}
      className={`group relative w-full overflow-hidden rounded-2xl border p-4 text-left transition-all duration-300 sm:p-5 ${
        active
          ? "border-yellow-400/60 bg-gradient-to-br from-yellow-500/[0.12] via-slate-950 to-slate-950 shadow-[0_0_40px_rgba(250,204,21,0.14)]"
          : "border-slate-800 bg-slate-950/70 hover:border-slate-600"
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <span
            className={`flex h-10 w-10 items-center justify-center rounded-xl text-lg ${
              active ? "bg-yellow-400/15 ring-1 ring-yellow-400/40" : "bg-slate-900 ring-1 ring-slate-700"
            }`}
          >
            {icon}
          </span>
          <div>
            <p className={`text-sm font-semibold ${active ? "text-yellow-100" : "text-slate-200"}`}>{name}</p>
            <p className="text-xs text-slate-500">{subtitle}</p>
          </div>
        </div>
        <p className="text-right">
          <span className={`text-2xl font-bold tabular-nums ${active ? "text-yellow-200" : "text-slate-100"}`}>
            {unlocked}
          </span>
          <span className="text-sm text-slate-500">/12</span>
        </p>
      </div>
      <div className="mt-4">
        <ProgressSegments unlocked={unlocked} />
      </div>
      <p className="mt-3 text-xs text-slate-400">
        {done ? (
          <span className="text-emerald-300">Every package unlocked</span>
        ) : (
          <>
            Next: <span className="font-semibold text-slate-200">Package {unlocked + 1}</span>
            <span className="text-slate-600"> · </span>
            <span className="font-semibold text-yellow-200">${nextPrice}</span>
          </>
        )}
      </p>
    </button>
  );
}

export const ChapterGrid = () => {
  const { address } = useAccount();
  const registrationUpgradeBlocked = isRegistrationUpgradeBlocked(address);
  const publicClient = usePublicClient();
  const { writeContractAsync } = useWriteContract();
  const {
    userData,
    loading,
    chapterPrices,
    usdtAllowance,
    usdtBalance,
    paymentTokenSymbol,
    paymentTokens,
    selectedPaymentTokenAddress,
    setSelectedPaymentTokenAddress,
    fetchAllTrack1Chapters,
    fetchAllTrack2Chapters,
    activeChain,
    isHubChain,
    dataScopeLabel,
    contractConfig,
    refetchAllData,
    activePaymentToken,
    joinLibrary,
    buyChapterBatch,
    ensureBsc,
  } = useQuantuMatrix() as ReturnType<typeof useQuantuMatrix> & {
    activePaymentToken?: {
      symbol: string;
      address: `0x${string}`;
      decimals: number;
    };
    joinLibrary: (referrer: string) => Promise<`0x${string}`>;
  };
  const searchParams = useSearchParams();
  const urlReferral = searchParams.get("ref");

  const resolvedPaymentToken =
    activePaymentToken ||
    paymentTokens?.find(
      (token) =>
        token.address.toLowerCase() === selectedPaymentTokenAddress?.toLowerCase(),
    ) ||
    paymentTokens?.[0];

  const [currentlyApproving, setCurrentlyApproving] = useState<{
    track: number;
    chapter: number;
  } | null>(null);
  const [batchTrack, setBatchTrack] = useState(1);
  const [batchQuantity, setBatchQuantity] = useState(1);
  const [isBatchBuying, setIsBatchBuying] = useState(false);
  const [track1States, setTrack1States] = useState<Record<number, "active" | "blocked">>({});
  const [track2States, setTrack2States] = useState<Record<number, "active" | "blocked">>({});
  const [feeBreakdown, setFeeBreakdown] = useState<FeeBreakdown | null>(null);
  const t = useTranslations("ChaptersPage.ChapterGrid");
  const effectiveReferralAddress = useMemo(() => {
    if (typeof window === "undefined") {
      return urlReferral || FALLBACK_REFERRER;
    }

    return (
      window.localStorage.getItem(REFERRAL_STORAGE_KEY) ||
      urlReferral ||
      FALLBACK_REFERRER
    );
  }, [urlReferral]);
  const resolvedUnlockedState = useMemo(
    () => ({
      track1Unlocked: userData?.hubTrack1Unlocked ?? userData?.track1Unlocked ?? 0,
      track2Unlocked: userData?.hubTrack2Unlocked ?? userData?.track2Unlocked ?? 0,
    }),
    [
      userData?.hubTrack1Unlocked,
      userData?.hubTrack2Unlocked,
      userData?.track1Unlocked,
      userData?.track2Unlocked,
    ],
  );
  const nextAvailableChapter = useMemo(() => {
    const unlocked = batchTrack === 1
      ? resolvedUnlockedState.track1Unlocked
      : resolvedUnlockedState.track2Unlocked;
    return Math.min(12, Math.max(1, unlocked + 1));
  }, [batchTrack, resolvedUnlockedState]);
  const allChaptersUnlocked = nextAvailableChapter >= 12 && (
    batchTrack === 1
      ? resolvedUnlockedState.track1Unlocked >= 12
      : resolvedUnlockedState.track2Unlocked >= 12
  );
  const maxBatchQuantity = useMemo(
    () => Math.max(0, 12 - nextAvailableChapter + 1),
    [nextAvailableChapter],
  );
  const batchStart = nextAvailableChapter;
  const batchEnd = Math.min(12, batchStart + Math.max(0, batchQuantity - 1));

  useEffect(() => {
    const loadChapterStates = async () => {
      if (!userData?.exists) {
        setTrack1States({});
        setTrack2States({});
        return;
      }

      try {
        const [track1Data, track2Data] = await Promise.all([
          address && userData.track1Unlocked > 0
            ? fetchAllTrack1Chapters(address, userData.track1Unlocked)
            : Promise.resolve({}),
          address && userData.track2Unlocked > 0
            ? fetchAllTrack2Chapters(address, userData.track2Unlocked)
            : Promise.resolve({}),
        ]);

        const nextTrack1: Record<number, "active" | "blocked"> = {};
        Object.entries(track1Data || {}).forEach(([chapter, data]) => {
          const chapterData = data as MatrixChapterState;
          nextTrack1[Number(chapter)] = chapterData.blocked ? "blocked" : "active";
        });

        const nextTrack2: Record<number, "active" | "blocked"> = {};
        Object.entries(track2Data || {}).forEach(([chapter, data]) => {
          const chapterData = data as MatrixChapterState;
          nextTrack2[Number(chapter)] = chapterData.blocked ? "blocked" : "active";
        });

        setTrack1States(nextTrack1);
        setTrack2States(nextTrack2);
      } catch (error) {
        console.error("Failed to load chapter matrix states:", error);
      }
    };

    void loadChapterStates();
  }, [
    fetchAllTrack1Chapters,
    fetchAllTrack2Chapters,
    address,
    userData?.exists,
    userData?.track1Unlocked,
    userData?.track2Unlocked,
  ]);

  useEffect(() => {
    setBatchQuantity(1);
  }, [nextAvailableChapter, batchTrack]);

  useEffect(() => {
    let cancelled = false;

    const quotePurchase = async () => {
      if (!resolvedPaymentToken) {
        setFeeBreakdown(null);
        return;
      }

      try {
        const totalUsd = Array.from(
          { length: Math.max(0, batchQuantity) },
          (_, index) => batchStart + index,
        ).reduce(
          (total, chapter) => total + toBigIntSafe(getChapterPrice(chapter)),
          BigInt(0),
        );
        const tokenAmount = rawAmountFrom18(totalUsd, resolvedPaymentToken.decimals);
        if (!cancelled) {
          setFeeBreakdown({
            totalUsd: formatUnits(totalUsd, 18),
            tokenAmount: formatUnits(tokenAmount, resolvedPaymentToken.decimals),
          });
        }
      } catch (error) {
        console.error("Failed to quote purchase fees:", error);
        if (!cancelled) {
          setFeeBreakdown(null);
        }
      }
    };

    void quotePurchase();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [batchStart, batchQuantity, resolvedPaymentToken, chapterPrices]);

  const getPurchaseState = (track: number, chapter: number) => {
    const state = getBasePurchaseState(track, chapter);
    if (registrationUpgradeBlocked && state.canAct) {
      return {
        canAct: false,
        statusOverride: REGISTRATION_UPGRADE_DISABLED_MESSAGE,
        actionLabel: "Disabled",
      };
    }
    return state;
  };

  const getBasePurchaseState = (track: number, chapter: number) => {
    const unlocked = track === 1
      ? resolvedUnlockedState.track1Unlocked
      : resolvedUnlockedState.track2Unlocked;

    if (!userData?.exists) {
      if (chapter === 1) {
        return {
          canAct: true,
          statusOverride: "Register a Computer License to unlock Package 1 on both tracks.",
          actionLabel: "Register License",
        };
      }

      return {
        canAct: false,
        statusOverride: "Register a Computer License before buying later packages.",
        actionLabel: "Join first",
      };
    }

    if (chapter <= unlocked) {
      return {
        canAct: false,
        statusOverride: undefined,
        actionLabel: undefined,
      };
    }

    if (chapter !== unlocked + 1) {
      return {
        canAct: false,
        statusOverride: `Unlock Package ${chapter - 1} first`,
        actionLabel: "Locked",
      };
    }

    return {
      canAct: true,
      statusOverride: undefined,
      actionLabel: undefined,
    };
  };

  /** Approves exactly `costUsd18` (18-decimal USD), the cost of the purchase being made. */
  const approveForTarget = async (
    costUsd18: bigint,
    label?: { track: number; chapter: number },
  ) => {
    const toastId = "package-approval";
    if (registrationUpgradeBlocked) {
      throw new Error(REGISTRATION_UPGRADE_DISABLED_MESSAGE);
    }
    if (!publicClient || !resolvedPaymentToken) {
      throw new Error("Wallet client not available. Please connect your wallet.");
    }

    await ensureBsc();
    const spender = contractConfig.address as `0x${string}`;
    if (costUsd18 <= BigInt(0)) {
      throw new Error("Nothing to approve: the package price is not loaded yet.");
    }
    const approvalAmount = formatUnits(costUsd18, 18);
    const amountInUnits = parseUnits(approvalAmount, resolvedPaymentToken.decimals);

    try {
      if (label) {
        setCurrentlyApproving(label);
      }
      toast.loading("Open your wallet to approve", {
        id: toastId,
        description: `Approve ${approvalAmount} ${resolvedPaymentToken.symbol} for this purchase.`,
      });
      const hash = await withWalletConfirmTimeout(
        writeContractAsync({
          address: resolvedPaymentToken.address,
          abi: USDT_ABI,
          functionName: "approve",
          args: [spender, amountInUnits],
          chainId: 56,
        }),
      );
      toast.loading("Approval submitted", {
        id: toastId,
        description: `${resolvedPaymentToken.symbol} approval is waiting for confirmation.`,
      });
      const receipt = await publicClient.waitForTransactionReceipt({
        hash,
        confirmations: 1,
      });
      if (receipt.status !== "success") {
        throw new Error("Approval failed on-chain.");
      }
      toast.success("Approval confirmed", {
        id: toastId,
        description: `${resolvedPaymentToken.symbol} is approved for license and package purchases.`,
      });
      await refetchAllData({ showToast: false });
      return hash;
    } catch (error) {
      toast.error("Approval failed", {
        id: toastId,
        description: formatTxError(
          error,
          `Failed to approve ${resolvedPaymentToken.symbol}.`,
        ),
      });
      throw error;
    } finally {
      if (label) {
        setCurrentlyApproving(null);
      }
    }
  };

  const executePurchase = async (track: number, startChapter: number, endChapter: number) => {
    if (registrationUpgradeBlocked) {
      throw new Error(REGISTRATION_UPGRADE_DISABLED_MESSAGE);
    }

    // The hook switches the wallet to BSC, simulates, sends and reports the
    // result in a toast; this only routes between registration and purchase.
    if (!userData?.exists) {
      if (startChapter !== 1 || endChapter !== 1) {
        throw new Error("Register your Computer License before buying later packages.");
      }
      return joinLibrary(effectiveReferralAddress);
    }

    return buyChapterBatch(track, startChapter, endChapter);
  };

  const handleBuyChapter = async (track: number, chapter: number) => {
    try {
      await executePurchase(track, chapter, chapter);
    } catch (error: any) {
      console.error("Purchase failed:", error);
    }
  };

  const handleApproveUsdt = async (
    amount: string,
    track: number,
    chapter: number,
  ) => {
    try {
      // ChapterCard passes the tier price in 18-decimal units
      await approveForTarget(toBigIntSafe(amount), { track, chapter });
    } catch (error: any) {
      console.error("Approval failed:", error);
    }
  };

  const handleBatchBuy = async () => {
    try {
      setIsBatchBuying(true);
      await executePurchase(batchTrack, batchStart, batchEnd);
    } catch (error: any) {
      console.error("Batch purchase failed:", error);
    } finally {
      setIsBatchBuying(false);
    }
  };

  const getChapterPrice = (chapter: number) => {
    if (!chapterPrices || chapterPrices.length === 0) return "0";
    return chapterPrices[chapter - 1]?.toString() || "0";
  };

  const needsApproval = (chapterPrice: string) => {
    if (!chapterPrice || chapterPrice === "0") return false;

    try {
      const priceNumber = parseFloat(formatUnits(toBigIntSafe(chapterPrice), 18));
      const allowanceNumber = parseFloat(usdtAllowance || "0");
      return allowanceNumber < priceNumber;
    } catch (error) {
      console.error("Error checking approval:", error);
      return false;
    }
  };

  const isProcessing = loading;
  const batchCost = Array.from(
    { length: Math.max(0, batchQuantity) },
    (_, index) => batchStart + index,
  ).reduce((total, chapter) => total + toBigIntSafe(getChapterPrice(chapter)), BigInt(0));
  const batchNeedsApproval = needsApproval(batchCost.toString());
  const batchDisabled =
    isProcessing ||
    isBatchBuying ||
    !userData?.exists ||
    maxBatchQuantity === 0 ||
    batchStart < 1 ||
    batchEnd > 12 ||
    batchEnd < batchStart;

  const isChapterApproving = (track: number, chapter: number) => {
    return (
      currentlyApproving?.track === track &&
      currentlyApproving?.chapter === chapter
    );
  };

  const chapterCount = Math.max(0, batchQuantity);
  const activeTrack = batchTrack;
  const tokenSymbol = resolvedPaymentToken?.symbol || paymentTokenSymbol || "USDT";
  const balanceNum = parseFloat(usdtBalance || "0");
  const batchCostNum = Number(formatUnits(batchCost, 18));
  const shortOfBalance = userData?.exists && !allChaptersUnlocked && balanceNum < batchCostNum;
  const batchRange = Array.from({ length: chapterCount }, (_, k) => batchStart + k).filter((c) => c <= 12);

  const renderCard = (track: number, chapter: number, index: number) => {
    const chapterPrice = getChapterPrice(chapter);
    const purchaseState = getPurchaseState(track, chapter);
    const unlockedOnTrack = track === 1 ? resolvedUnlockedState.track1Unlocked : resolvedUnlockedState.track2Unlocked;
    return (
      <motion.div
        key={`track${track}-${chapter}`}
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, delay: Math.min(index, 8) * 0.035 }}
      >
        <ChapterCard
          track={track}
          chapter={chapter}
          title={CHAPTER_NAMES[chapter as keyof typeof CHAPTER_NAMES]}
          price={chapterPrice}
          isUnlocked={Boolean(userData?.exists) && unlockedOnTrack >= chapter}
          chapterState={(track === 1 ? track1States : track2States)[chapter]}
          isNext={Boolean(userData?.exists) && chapter === unlockedOnTrack + 1}
          onPurchase={handleBuyChapter}
          onApprove={(amount) => handleApproveUsdt(amount, track, chapter)}
          disabled={isProcessing || !purchaseState.canAct}
          needsApproval={needsApproval(chapterPrice)}
          isApproving={isChapterApproving(track, chapter)}
          actionLabel={purchaseState.actionLabel}
          statusOverride={purchaseState.statusOverride}
        />
      </motion.div>
    );
  };

  const ctaLabel = registrationUpgradeBlocked
    ? "Upgrades paused"
    : isBatchBuying
      ? "Processing…"
      : allChaptersUnlocked
        ? "All packages unlocked"
        : batchNeedsApproval
          ? `Approve ${usdFrom18(batchCost)} ${tokenSymbol}`
          : chapterCount > 1
            ? `Unlock Packages ${batchStart}–${batchEnd}`
            : `Unlock Package ${batchStart}`;

  return (
    <div className="space-y-4 md:space-y-6">
      {/* Phones: a compact track switch with progress */}
      <div className="grid grid-cols-2 gap-1.5 rounded-[22px] border border-white/[0.07] bg-[#0b0d12] p-1.5 md:hidden">
        {([1, 2] as const).map((tr) => {
          const unlocked = tr === 1 ? resolvedUnlockedState.track1Unlocked : resolvedUnlockedState.track2Unlocked;
          const on = activeTrack === tr;
          return (
            <button
              key={tr}
              type="button"
              onClick={() => setBatchTrack(tr)}
              aria-pressed={on}
              className={`rounded-[18px] px-3 py-2.5 text-left transition ${
                on ? "bg-[linear-gradient(135deg,rgba(255,226,161,0.16),rgba(214,161,60,0.06))] ring-1 ring-[#f1d285]/40" : ""
              }`}
            >
              <span className="flex items-baseline justify-between">
                <span className={`text-sm font-semibold ${on ? "text-[#f1d285]" : "text-slate-400"}`}>{tr === 1 ? "X3" : "X6"}</span>
                <span className="text-xs tabular-nums text-slate-400">
                  <b className={on ? "text-[#f6ecd4]" : "text-slate-300"}>{unlocked}</b>/12
                </span>
              </span>
              <span className="mt-2 flex gap-0.5">
                {Array.from({ length: 12 }, (_, i) => (
                  <span key={i} className={`h-1 flex-1 rounded-full ${i < unlocked ? (on ? "bg-[#f1d285]" : "bg-slate-500") : "bg-white/[0.08]"}`} />
                ))}
              </span>
            </button>
          );
        })}
      </div>

      {/* Progress overview: one tile per track, doubling as the track switcher */}
      <div className="hidden grid-cols-1 gap-3 md:grid md:grid-cols-2">
        <TrackTile
          icon="📚"
          name={t("tracks.x3")}
          subtitle="Direct referrals · 3 positions"
          unlocked={resolvedUnlockedState.track1Unlocked}
          nextPrice={usdFrom18(getChapterPrice(Math.min(12, resolvedUnlockedState.track1Unlocked + 1)))}
          active={activeTrack === 1}
          onSelect={() => setBatchTrack(1)}
        />
        <TrackTile
          icon="🧠"
          name={t("tracks.x6")}
          subtitle="Team spillover · 6 positions"
          unlocked={resolvedUnlockedState.track2Unlocked}
          nextPrice={usdFrom18(getChapterPrice(Math.min(12, resolvedUnlockedState.track2Unlocked + 1)))}
          active={activeTrack === 2}
          onSelect={() => setBatchTrack(2)}
        />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        {/* Unlock panel: sticky on desktop, first on tablets; phones use the buy bar below */}
        <aside className="order-first hidden md:block lg:order-last">
          <div className="rounded-2xl border border-yellow-500/20 bg-gradient-to-b from-slate-950 via-slate-950 to-black p-5 shadow-[0_0_45px_rgba(0,0,0,0.6)] lg:sticky lg:top-24">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-[0.65rem] font-semibold uppercase tracking-[0.2em] text-yellow-300/80">
                  {activeTrack === 1 ? t("tracks.x3") : t("tracks.x6")}
                </p>
                <h4 className="mt-1 text-lg font-semibold text-slate-50">Unlock packages</h4>
              </div>
              <span className="rounded-full border border-slate-700 bg-slate-900 px-3 py-1 text-xs font-semibold text-slate-300">
                {allChaptersUnlocked ? "12 / 12" : chapterCount > 1 ? `Pkg ${batchStart}–${batchEnd}` : `Pkg ${batchStart}`}
              </span>
            </div>

            {!allChaptersUnlocked && userData?.exists && (
              <>
                <div className="mt-5 flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/60 p-2">
                  <button
                    type="button"
                    aria-label="Fewer packages"
                    onClick={() => setBatchQuantity((current) => Math.max(1, current - 1))}
                    disabled={isProcessing || isBatchBuying || batchQuantity <= 1}
                    className="flex h-10 w-10 items-center justify-center rounded-lg text-xl font-semibold text-slate-200 transition hover:bg-slate-800 hover:text-yellow-300 disabled:cursor-not-allowed disabled:opacity-30"
                  >
                    −
                  </button>
                  <div className="text-center">
                    <p className="text-2xl font-bold leading-none text-slate-50 tabular-nums">{chapterCount}</p>
                    <p className="mt-1 text-[0.65rem] uppercase tracking-wide text-slate-500">
                      package{chapterCount === 1 ? "" : "s"}
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label="More packages"
                    onClick={() => setBatchQuantity((current) => Math.min(maxBatchQuantity || 1, current + 1))}
                    disabled={isProcessing || isBatchBuying || maxBatchQuantity === 0 || batchQuantity >= maxBatchQuantity}
                    className="flex h-10 w-10 items-center justify-center rounded-lg text-xl font-semibold text-slate-200 transition hover:bg-slate-800 hover:text-yellow-300 disabled:cursor-not-allowed disabled:opacity-30"
                  >
                    +
                  </button>
                </div>

                <ul className="mt-4 space-y-1.5">
                  {batchRange.map((c) => (
                    <li key={c} className="flex items-center justify-between text-sm">
                      <span className="truncate pr-3 text-slate-400">
                        <span className="font-medium text-slate-300">Package {c}</span>
                        <span className="text-slate-500"> · {CHAPTER_NAMES[c as keyof typeof CHAPTER_NAMES]?.replace(/^Chapter \d+:\s*/, "")}</span>
                      </span>
                      <span className="shrink-0 font-medium text-slate-200 tabular-nums">${usdFrom18(getChapterPrice(c))}</span>
                    </li>
                  ))}
                </ul>

                <div className="mt-4 flex items-end justify-between border-t border-slate-800 pt-4">
                  <span className="text-sm text-slate-400">Total</span>
                  <span className="text-2xl font-bold text-yellow-200 tabular-nums">
                    {feeBreakdown ? `$${Number(feeBreakdown.totalUsd).toLocaleString(undefined, { maximumFractionDigits: 2 })}` : "…"}
                  </span>
                </div>
              </>
            )}

            {paymentTokens?.length > 1 && (
              <label className="mt-4 flex items-center justify-between gap-3 text-sm">
                <span className="text-slate-400">Pay with</span>
                <select
                  value={selectedPaymentTokenAddress}
                  onChange={(event) => setSelectedPaymentTokenAddress(event.target.value as `0x${string}`)}
                  className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-slate-100"
                >
                  {paymentTokens.map((token) => (
                    <option key={token.address} value={token.address}>
                      {token.symbol}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <button
              type="button"
              onClick={batchNeedsApproval ? () => approveForTarget(batchCost) : handleBatchBuy}
              disabled={batchDisabled || allChaptersUnlocked || registrationUpgradeBlocked}
              className="mt-5 w-full rounded-xl bg-gradient-to-r from-yellow-300 via-amber-400 to-yellow-500 px-4 py-3.5 text-sm font-semibold text-black shadow-[0_10px_30px_rgba(234,179,8,0.25)] transition hover:brightness-110 active:scale-[0.99] disabled:cursor-not-allowed disabled:from-slate-800 disabled:via-slate-800 disabled:to-slate-800 disabled:text-slate-500 disabled:shadow-none"
            >
              {ctaLabel}
            </button>
            {batchNeedsApproval && !registrationUpgradeBlocked && !allChaptersUnlocked && (
              <p className="mt-2 text-center text-xs text-slate-500">Step 1 of 2 — approve, then unlock.</p>
            )}
            {shortOfBalance && !registrationUpgradeBlocked && (
              <p className="mt-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                You need {usdFrom18(batchCost)} {tokenSymbol}; your wallet has {balanceNum.toFixed(2)}.
              </p>
            )}

            <dl className="mt-5 space-y-2 border-t border-slate-800 pt-4 text-xs">
              <div className="flex justify-between">
                <dt className="text-slate-500">{t("balance.title")}</dt>
                <dd className="font-semibold text-slate-200 tabular-nums">
                  {balanceNum.toFixed(2)} {tokenSymbol}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">{t("balance.approved")}</dt>
                <dd className="font-semibold text-yellow-200 tabular-nums">
                  {Number(usdtAllowance || 0).toFixed(2)} {tokenSymbol}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Network</dt>
                <dd className="font-semibold text-slate-200">{activeChain.name}</dd>
              </div>
            </dl>
            {!isHubChain && (
              <p className="mt-3 text-xs text-cyan-200/80">Your wallet will switch to BNB Smart Chain when you buy.</p>
            )}
          </div>
        </aside>

        {/* Chapters of the selected track */}
        <section>
          <div className="mb-4 flex items-center justify-between gap-3">
            <h3 className="text-base font-semibold text-white sm:text-xl">
              {activeTrack === 1 ? t("tracks.x3") : t("tracks.x6")}
            </h3>
            <div className="hidden items-center gap-3 text-[0.7rem] text-slate-500 sm:flex">
              <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-emerald-400" />Unlocked</span>
              <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-yellow-400" />Next</span>
              <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-slate-600" />Locked</span>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 sm:gap-4 xl:grid-cols-3">
            {Array.from({ length: 12 }, (_, k) => k + 1).map((chapter, index) => renderCard(activeTrack, chapter, index))}
          </div>
        </section>
      </div>

      {/* Phones: sticky buy bar above the tab dock */}
      {userData?.exists && !allChaptersUnlocked && (
        <>
          <div className="h-36 md:hidden" aria-hidden="true" />
          <div className="fixed inset-x-3 bottom-[calc(92px+env(safe-area-inset-bottom))] z-30 rounded-[24px] border border-[#f1d285]/25 bg-[rgba(12,14,20,0.94)] p-3 shadow-[0_-10px_40px_rgba(0,0,0,0.6)] backdrop-blur-2xl md:hidden">
            <div className="flex items-center gap-3">
              <div className="flex items-center rounded-full border border-white/10 bg-black/40">
                <button
                  type="button"
                  aria-label="Fewer packages"
                  onClick={() => setBatchQuantity((current) => Math.max(1, current - 1))}
                  disabled={isProcessing || isBatchBuying || batchQuantity <= 1}
                  className="flex h-9 w-9 items-center justify-center text-lg text-slate-200 disabled:opacity-30"
                >
                  −
                </button>
                <span className="min-w-[1.5rem] text-center text-sm font-bold tabular-nums text-[#f6ecd4]">{chapterCount}</span>
                <button
                  type="button"
                  aria-label="More packages"
                  onClick={() => setBatchQuantity((current) => Math.min(maxBatchQuantity || 1, current + 1))}
                  disabled={isProcessing || isBatchBuying || maxBatchQuantity === 0 || batchQuantity >= maxBatchQuantity}
                  className="flex h-9 w-9 items-center justify-center text-lg text-slate-200 disabled:opacity-30"
                >
                  +
                </button>
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs text-slate-400">
                  {activeTrack === 1 ? "X3" : "X6"} · {chapterCount > 1 ? `Packages ${batchStart}–${batchEnd}` : `Package ${batchStart}`}
                </p>
                <p className="font-serif text-xl font-semibold leading-tight text-[#f1d285] tabular-nums">
                  {feeBreakdown ? `$${Number(feeBreakdown.totalUsd).toLocaleString(undefined, { maximumFractionDigits: 2 })}` : "…"}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={batchNeedsApproval ? () => approveForTarget(batchCost) : handleBatchBuy}
              disabled={batchDisabled || registrationUpgradeBlocked}
              className="mt-2.5 h-12 w-full rounded-2xl bg-[linear-gradient(135deg,#ffe2a1,#f1d285_45%,#d6a13c)] text-sm font-bold text-[#120d04] shadow-[0_10px_26px_-10px_rgba(241,210,133,0.7)] active:scale-[0.99] disabled:bg-none disabled:bg-slate-800 disabled:text-slate-500 disabled:shadow-none"
            >
              {ctaLabel}
            </button>
            <p className={`mt-1.5 text-center text-[0.68rem] ${shortOfBalance ? "text-amber-300" : "text-slate-500"}`}>
              {shortOfBalance
                ? `You need ${usdFrom18(batchCost)} ${tokenSymbol}; wallet has ${balanceNum.toFixed(2)}`
                : batchNeedsApproval
                  ? "Step 1 of 2 — approve, then unlock"
                  : `${t("balance.title")}: ${balanceNum.toFixed(2)} ${tokenSymbol}`}
            </p>
          </div>
        </>
      )}

      {(isProcessing || currentlyApproving) && (
        <div className="fixed bottom-4 right-4 z-40 rounded-xl border border-yellow-500/20 bg-[rgba(8,8,8,0.95)] p-4 shadow-lg">
          <div className="flex items-center space-x-3">
            <div className="h-4 w-4 animate-spin rounded-full border-2 border-yellow-400 border-t-transparent"></div>
            <span className="text-sm text-slate-300">
              {currentlyApproving ? t("transactionStatus.approving") : t("transactionStatus.processing")}
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
