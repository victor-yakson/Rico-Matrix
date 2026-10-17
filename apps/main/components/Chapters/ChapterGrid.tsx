"use client";

import {
  useQuantuMatrix,
  notifyTelegramContractAlert,
  notifyGiveawayActivity,
  REGISTRATION_UPGRADE_DISABLED,
  REGISTRATION_UPGRADE_DISABLED_MESSAGE,
} from "../../hooks/useQuantuMatrix";
import { ChapterCard } from "./ChapterCard";
import {
  CHAPTER_NAMES,
  FRANCHISE_ROOT_LICENSE_ADDRESS,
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
import { RewardCelebrationModal } from "../Giveaway/RewardCelebrationModal";

type MatrixChapterState = {
  blocked?: boolean;
};

type FeeBreakdown = {
  totalUsd: string;
  tokenAmount: string;
};

const WALLET_CONFIRM_TIMEOUT_MS = 45000;
// License #1 on the franchise hub; always registered.
const FALLBACK_REFERRER = FRANCHISE_ROOT_LICENSE_ADDRESS;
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
      return "Register your account first before buying later chapters.";
    }
    if (message.includes(OUT_OF_SEQUENCE_SELECTOR)) {
      return "Buy the next unlocked chapter in sequence first.";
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
      return "Buy the next unlocked chapter in sequence first.";
    }
    if (message.includes("PreviousChapterRequired")) {
      return "You need to buy the next unlocked chapter in sequence.";
    }
    if (message.includes("ChapterAlreadyUnlocked")) {
      return "That chapter is already unlocked on your account.";
    }
    if (message.includes("InvalidBatch")) {
      return "Choose a valid continuous chapter range.";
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

function SegmentedControl<T extends string | number>({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: T;
  onChange: (value: T) => void;
  options: { value: T; label: string }[];
}) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-[0.65rem] font-medium uppercase tracking-wide text-slate-500">
        {label}
      </span>
      <div className="flex rounded-lg border border-slate-700 bg-slate-900 p-0.5">
        {options.map((option) => (
          <button
            key={String(option.value)}
            type="button"
            onClick={() => onChange(option.value)}
            className={`flex-1 rounded-md px-2 py-1.5 text-xs font-semibold transition ${
              value === option.value
                ? "bg-gradient-to-r from-yellow-400 to-amber-500 text-black"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function BatchStat({
  label,
  value,
  accent,
}: {
  label: string;
  value: string;
  accent?: boolean;
}) {
  return (
    <div className="rounded-lg border border-slate-700/60 bg-slate-950/50 px-2 py-1.5 text-center">
      <p
        className={`truncate text-sm font-semibold ${
          accent ? "text-yellow-300" : "text-slate-100"
        }`}
      >
        {value}
      </p>
      <p className="mt-0.5 text-[0.6rem] uppercase tracking-wide text-slate-500">
        {label}
      </p>
    </div>
  );
}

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

export const ChapterGrid = () => {
  const { address } = useAccount();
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
  const [showRewardCelebration, setShowRewardCelebration] = useState(false);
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
    if (REGISTRATION_UPGRADE_DISABLED && state.canAct) {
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
        statusOverride: "Buy the next package tier in sequence first.",
        actionLabel: "Locked in sequence",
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
    if (REGISTRATION_UPGRADE_DISABLED) {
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
    if (REGISTRATION_UPGRADE_DISABLED) {
      throw new Error(REGISTRATION_UPGRADE_DISABLED_MESSAGE);
    }

    // The hook switches the wallet to BSC, simulates, sends and reports the
    // result in a toast; this only routes between registration and purchase.
    if (!userData?.exists) {
      if (startChapter !== 1 || endChapter !== 1) {
        throw new Error("Register your Computer License before buying later packages.");
      }
      const hash = await joinLibrary(effectiveReferralAddress);
      setShowRewardCelebration(true);
      return hash;
    }

    const hash = await buyChapterBatch(track, startChapter, endChapter);
    void notifyGiveawayActivity("chapter-upgrade", hash, activeChain.id);
    return hash;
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

  const track1Chapters = Array.from({ length: 12 }, (_, i) => i + 1);
  const track2Chapters = Array.from({ length: 12 }, (_, i) => i + 1);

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

  return (
    <div className="space-y-8">
      <div className="theme-panel-soft rounded-2xl p-4">
        <div className="flex flex-col gap-2">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-cyan-200">
            Network
          </p>
          <p className="text-base font-semibold text-slate-50">
            {activeChain.name}
          </p>
          <p className="text-sm text-slate-300">
            {isHubChain
              ? "Computer Licenses and Software Packages are bought directly on BNB Smart Chain."
              : "Licenses and packages are only sold on BNB Smart Chain. Your wallet will be asked to switch to BSC when you buy."}
          </p>
          <p className="text-xs text-cyan-100/80">Data source: {dataScopeLabel}</p>
        </div>
      </div>

      <div className="theme-panel-soft rounded-2xl p-4">
        <div className="flex items-center justify-between">
          <div>
            <h4 className="text-sm font-medium text-slate-400">
              {t("balance.title")}
            </h4>
            <p className="text-lg font-bold text-slate-50">
              {Number(usdtBalance).toFixed(2) || "0"} {paymentTokenSymbol || t("balance.currency")}
            </p>
          </div>
          <div>
            <h4 className="text-sm font-medium text-slate-400">
              {t("balance.approved")}
            </h4>
            <p className="text-lg font-bold text-yellow-300">
              {Number(usdtAllowance).toFixed(2) || "0"} {paymentTokenSymbol || t("balance.currency")}
            </p>
          </div>
        </div>
        {parseFloat(usdtBalance || "0") === 0 && (
          <div className="mt-2 text-sm text-amber-400">
            {t("balance.warning")}
          </div>
        )}
      </div>

      <div className="theme-panel-soft rounded-2xl p-4 sm:p-5">
        <div className="flex items-center justify-between gap-3">
          <h4 className="text-base font-semibold text-slate-50">Batch buy</h4>
          <span className="rounded-full border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs font-medium text-slate-300">
            Ch. {allChaptersUnlocked ? "12/12" : `${batchStart}–${batchEnd}`}
          </span>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2">
          <SegmentedControl
            label="Track"
            value={batchTrack}
            onChange={(value) => setBatchTrack(value)}
            options={[
              { value: 1, label: "X3" },
              { value: 2, label: "X6" },
            ]}
          />
          {paymentTokens?.length > 1 && (
            <label className="flex flex-col gap-1">
              <span className="text-[0.65rem] font-medium uppercase tracking-wide text-slate-500">
                Token
              </span>
              <select
                value={selectedPaymentTokenAddress}
                onChange={(event) =>
                  setSelectedPaymentTokenAddress(event.target.value as `0x${string}`)
                }
                className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-xs font-semibold text-slate-100"
              >
                {paymentTokens.map((token) => (
                  <option key={token.address} value={token.address}>
                    {token.symbol}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>

        <div className="mt-3 rounded-xl border border-slate-700/70 bg-slate-950/60 px-4 py-3">
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setBatchQuantity((current) => Math.max(1, current - 1))}
              disabled={isProcessing || isBatchBuying || batchQuantity <= 1}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-700 bg-slate-950 text-lg font-bold text-slate-100 transition hover:border-yellow-400 hover:text-yellow-300 disabled:cursor-not-allowed disabled:opacity-40"
            >
              −
            </button>
            <div className="flex-1 text-center">
              <p className="text-2xl font-bold leading-none text-slate-50">
                {chapterCount}
              </p>
              <p className="mt-1 text-[0.65rem] uppercase tracking-wide text-slate-500">
                package{chapterCount === 1 ? "" : "s"}
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                setBatchQuantity((current) =>
                  Math.min(maxBatchQuantity || 1, current + 1),
                )
              }
              disabled={
                isProcessing ||
                isBatchBuying ||
                maxBatchQuantity === 0 ||
                batchQuantity >= maxBatchQuantity
              }
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-700 bg-slate-950 text-lg font-bold text-slate-100 transition hover:border-yellow-400 hover:text-yellow-300 disabled:cursor-not-allowed disabled:opacity-40"
            >
              +
            </button>
          </div>
          <input
            type="range"
            min={1}
            max={Math.max(1, maxBatchQuantity)}
            value={Math.min(batchQuantity, Math.max(1, maxBatchQuantity))}
            onChange={(event) =>
              setBatchQuantity(
                Math.min(
                  Math.max(1, Number(event.target.value)),
                  Math.max(1, maxBatchQuantity),
                ),
              )
            }
            disabled={maxBatchQuantity === 0}
            className="mt-3 w-full accent-yellow-400 disabled:cursor-not-allowed disabled:opacity-40"
          />
        </div>

        {feeBreakdown ? (
          <div className="mt-3 grid grid-cols-2 gap-2">
            <BatchStat label="USD" value={`$${Number(feeBreakdown.totalUsd).toFixed(2)}`} accent />
            <BatchStat
              label={resolvedPaymentToken?.symbol || paymentTokenSymbol || "Token"}
              value={Number(feeBreakdown.tokenAmount).toFixed(4)}
            />
          </div>
        ) : (
          <p className="mt-3 text-xs text-slate-500">
            Loading package prices…
          </p>
        )}

        <button
          type="button"
          onClick={batchNeedsApproval ? () => approveForTarget(batchCost) : handleBatchBuy}
          disabled={batchDisabled || allChaptersUnlocked || REGISTRATION_UPGRADE_DISABLED}
          className="mt-3 w-full rounded-xl bg-gradient-to-r from-yellow-400 to-amber-500 px-4 py-3 text-sm font-semibold text-black transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {REGISTRATION_UPGRADE_DISABLED
            ? "Upgrades disabled"
            : isBatchBuying
            ? "Processing..."
            : allChaptersUnlocked
              ? "All packages unlocked"
            : batchNeedsApproval
              ? `Approve ${formatUnits(batchCost, 18)} ${paymentTokenSymbol || "USDT"}`
              : `Buy ${batchStart}-${batchEnd}`}
        </button>

      </div>

      <div>
        <div className="mb-6 flex items-center gap-3">
          <span className="theme-chip theme-chip--gold">📚 X3</span>
          <h3 className="text-2xl font-bold text-white">{t("tracks.x3")}</h3>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {track1Chapters.map((chapter, index) => {
            const chapterPrice = getChapterPrice(chapter);
            const purchaseState = getPurchaseState(1, chapter);
            const chapterNeedsApproval = needsApproval(chapterPrice);

            return (
              <motion.div
                key={`track1-${chapter}`}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3, delay: Math.min(index, 8) * 0.04 }}
              >
                <ChapterCard
                  track={1}
                  chapter={chapter}
                  title={CHAPTER_NAMES[chapter as keyof typeof CHAPTER_NAMES]}
                  price={chapterPrice}
                  isUnlocked={
                    userData?.exists && userData.track1Unlocked >= chapter
                  }
                  chapterState={track1States[chapter]}
                  onPurchase={handleBuyChapter}
                  onApprove={(amount) => handleApproveUsdt(amount, 1, chapter)}
                  disabled={isProcessing || !purchaseState.canAct}
                  needsApproval={chapterNeedsApproval}
                  isApproving={isChapterApproving(1, chapter)}
                  actionLabel={purchaseState.actionLabel}
                  statusOverride={purchaseState.statusOverride}
                />
              </motion.div>
            );
          })}
        </div>
      </div>

      <div>
        <div className="mb-6 flex items-center gap-3">
          <span className="theme-chip theme-chip--gold">🧠 X6</span>
          <h3 className="text-2xl font-bold text-white">{t("tracks.x6")}</h3>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {track2Chapters.map((chapter, index) => {
            const chapterPrice = getChapterPrice(chapter);
            const purchaseState = getPurchaseState(2, chapter);
            const chapterNeedsApproval = needsApproval(chapterPrice);

            return (
              <motion.div
                key={`track2-${chapter}`}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3, delay: Math.min(index, 8) * 0.04 }}
              >
                <ChapterCard
                  track={2}
                  chapter={chapter}
                  title={CHAPTER_NAMES[chapter as keyof typeof CHAPTER_NAMES]}
                  price={chapterPrice}
                  isUnlocked={
                    userData?.exists && userData.track2Unlocked >= chapter
                  }
                  chapterState={track2States[chapter]}
                  onPurchase={handleBuyChapter}
                  onApprove={(amount) => handleApproveUsdt(amount, 2, chapter)}
                  disabled={isProcessing || !purchaseState.canAct}
                  needsApproval={chapterNeedsApproval}
                  isApproving={isChapterApproving(2, chapter)}
                  actionLabel={purchaseState.actionLabel}
                  statusOverride={purchaseState.statusOverride}
                />
              </motion.div>
            );
          })}
        </div>
      </div>

      {(isProcessing || currentlyApproving) && (
        <div className="fixed bottom-4 right-4 rounded-lg border border-yellow-500/20 bg-[rgba(8,8,8,0.95)] p-4 shadow-lg">
          <div className="flex items-center space-x-3">
            <div className="animate-spin rounded-full h-4 w-4 border-2 border-yellow-400 border-t-transparent"></div>
            <span className="text-sm text-slate-300">
              {currentlyApproving
                  ? t("transactionStatus.approving")
                  : t("transactionStatus.processing")}
            </span>
          </div>
        </div>
      )}

      <RewardCelebrationModal
        open={showRewardCelebration}
        onClose={() => setShowRewardCelebration(false)}
      />
    </div>
  );
};
