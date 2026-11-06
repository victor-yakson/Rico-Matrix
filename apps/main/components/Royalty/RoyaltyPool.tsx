"use client";

import { useQuantuMatrix, ROYALTY_CLAIMS_DISABLED } from "../../hooks/useQuantuMatrix";
import { useState, useEffect } from "react";
import { useAccount, useWaitForTransactionReceipt } from "wagmi";
import { useTranslations } from "next-intl";
import { motion } from "framer-motion";
import { StatTile } from "@rico-matrix/ui";

export const RoyaltyPool = () => {
  const {
    userData,
    claimRoyalty,
    isHubChain,
    loading,
    refetchUserData,
    dataRefreshing,
    royaltyPayoutTokens,
    selectedRoyaltyPayoutTokenAddress,
    setSelectedRoyaltyPayoutTokenAddress,
  } = useQuantuMatrix();

  const [currentTxHash, setCurrentTxHash] = useState<`0x${string}` | null>(
    null
  );
  const t = useTranslations("RoyaltyPool");
  const { address } = useAccount();
  const [lastPackage, setLastPackage] = useState<{ address: string; at: number | null } | null>(null);

  const { isLoading: isConfirming, isSuccess: isConfirmed } =
    useWaitForTransactionReceipt({
      hash: currentTxHash ?? undefined,
      query: {
        enabled: !!currentTxHash,
      },
    });

  // Refetch data when transaction is confirmed
  useEffect(() => {
    if (isConfirmed) {
      refetchUserData();
      setCurrentTxHash(null);
    }
  }, [isConfirmed, refetchUserData]);

  useEffect(() => {
    if (!address) return;
    let cancelled = false;
    fetch(`/api/royalty/last-package?address=${address}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data?.ok) setLastPackage({ address, at: data.lastPackageAt });
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [address]);

  // undefined while loading; null when the wallet has no package on the current contracts.
  const lastPackageAt = address && lastPackage?.address === address ? lastPackage.at : undefined;

  const parseAmount = (value?: string) => {
    const parsed = Number.parseFloat(value || "0");
    return Number.isFinite(parsed) ? parsed : 0;
  };

  // Handle V3 royalty claim
  const handleClaimRoyaltyV3 = async () => {
    if (!userData?.exists) return;

    const v3Claimable = userData?.royaltyAvailable || "0";
    if (parseAmount(v3Claimable) === 0) return;

    try {
      const hash = await claimRoyalty();
      if (hash) {
        setCurrentTxHash(hash);
      }
    } catch (error) {
      console.error("V3 claim failed:", error);
      setCurrentTxHash(null);
    }
  };

  const isProcessing = loading || isConfirming;

  const v3ClaimableValue = parseAmount(userData?.royaltyAvailable || "0");
  const hasV3Royalty = v3ClaimableValue > 0;
  const canClaimV3 = v3ClaimableValue >= 0.5 && isHubChain;
  const royaltyPercent = userData?.exists ? userData.royaltyPercent : 0;
  const totalClaimed = userData?.exists ? Number(userData.royaltiesClaimed) : 0;

  const lastPackageLabel =
    lastPackageAt === undefined
      ? "…"
      : lastPackageAt
        ? new Date(lastPackageAt * 1000).toLocaleDateString(undefined, { month: "short", day: "numeric" })
        : "—";
  const infoItems = t.raw("info.items") as { icon: string; title: string; description: string }[];

  return (
    <>
      {dataRefreshing && (
        <div className="fixed left-1/2 top-20 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full border border-yellow-400/30 bg-slate-950/90 px-4 py-2 text-xs font-semibold text-yellow-100 shadow-[0_10px_30px_rgba(0,0,0,0.35)] backdrop-blur md:top-24">
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-yellow-300 border-t-transparent" />
          <span>Refreshing data</span>
        </div>
      )}

      {/* Phones: claim-first layout */}
      <div className="space-y-3 md:hidden">
        <motion.section
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45 }}
          className="relative overflow-hidden rounded-[28px] border border-[#f1d285]/25 bg-[radial-gradient(120%_90%_at_100%_0%,rgba(214,161,60,0.28),transparent_55%),linear-gradient(160deg,#1a160e,#0b0d12_60%)] p-5"
        >
          {/* Lifetime total first; what can be claimed now sits underneath with the action */}
          <p className="text-xs font-medium text-[#b9ab8c]">{t("stats.totalClaimed")}</p>
          <p className="mt-2 font-serif text-[3rem] font-semibold leading-none text-[#f6ecd4] tabular-nums">
            ${totalClaimed.toFixed(2)}
          </p>
          <p className="mt-2 text-xs text-[#857559]">{t("stats.claimedDescription")}</p>

          <div className="mt-5 rounded-2xl border border-white/[0.08] bg-black/30 p-4">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[0.68rem] font-semibold uppercase tracking-[0.14em] text-[#857559]">{t("stats.availableRoyalty")}</p>
                <p className={`mt-1 font-serif text-2xl font-semibold tabular-nums ${hasV3Royalty ? "text-[#f1d285]" : "text-slate-500"}`}>
                  ${v3ClaimableValue.toFixed(2)}
                </p>
              </div>
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-white/10 bg-black/30 px-2.5 py-1 text-[0.65rem] font-semibold text-slate-300">
                <span className={`h-1.5 w-1.5 rounded-full ${isProcessing ? "animate-pulse bg-yellow-300" : canClaimV3 ? "bg-emerald-400" : "bg-slate-500"}`} />
                {isProcessing ? t("status.processing") : canClaimV3 ? t("status.ready") : t("mobile.notYet")}
              </span>
            </div>
            <p className="mt-1.5 text-xs text-[#857559]">
              {ROYALTY_CLAIMS_DISABLED
                ? t("claims.disabled.title")
                : !isHubChain
                  ? t("mobile.switchHint")
                  : hasV3Royalty
                    ? v3ClaimableValue >= 0.5
                      ? t("stats.fromRecent")
                      : t("mobile.claimFrom")
                    : t("stats.noRoyalty")}
            </p>

            {royaltyPayoutTokens && royaltyPayoutTokens.length > 1 && hasV3Royalty && (
              <label className="mt-3 flex items-center justify-between gap-3 text-xs text-slate-400">
                {t("mobile.payoutToken")}
                <select
                  value={selectedRoyaltyPayoutTokenAddress}
                  onChange={(event) => setSelectedRoyaltyPayoutTokenAddress(event.target.value as `0x${string}`)}
                  disabled={isProcessing}
                  className="theme-input !min-h-0 rounded-lg px-2.5 py-1.5 text-xs font-semibold"
                >
                  {royaltyPayoutTokens.map((token) => (
                    <option key={token.address} value={token.address}>
                      {token.symbol}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <button
              type="button"
              onClick={handleClaimRoyaltyV3}
              disabled={!canClaimV3 || isProcessing || ROYALTY_CLAIMS_DISABLED}
              className="mt-4 h-12 w-full rounded-2xl bg-[linear-gradient(135deg,#ffe2a1,#f1d285_45%,#d6a13c)] text-sm font-bold text-[#120d04] shadow-[0_10px_26px_-10px_rgba(241,210,133,0.7)] active:scale-[0.99] disabled:bg-none disabled:bg-white/[0.06] disabled:text-slate-500 disabled:shadow-none"
            >
              {isProcessing ? t("status.processing") : isHubChain ? t("mobile.claim") : t("mobile.switchToClaim")}
            </button>
          </div>
        </motion.section>

        <div className="grid grid-cols-2 gap-2">
          {[
            { label: t("stats.currentShare"), value: `${royaltyPercent.toFixed(2)}%` },
            { label: t("stats.lastPackage"), value: lastPackageLabel },
          ].map((item) => (
            <div key={item.label} className="rounded-[18px] border border-white/[0.07] bg-[#0d1017] px-4 py-3">
              <p className="truncate text-[0.62rem] font-semibold uppercase tracking-wide text-[#857559]">{item.label}</p>
              <p className="mt-1 truncate font-serif text-lg font-semibold text-[#f6ecd4] tabular-nums">{item.value}</p>
            </div>
          ))}
        </div>

        <details className="group rounded-[22px] border border-white/[0.07] bg-[#0d1017] p-4 [&_summary::-webkit-details-marker]:hidden">
          <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-semibold text-[#f6ecd4]">
            {t("info.title")}
            <span className="text-[#f1d285] transition-transform group-open:rotate-45">+</span>
          </summary>
          <ul className="mt-3 space-y-3">
            {infoItems.map((item, index) => (
              <li key={index} className="flex gap-3 text-sm">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#f1d285]/10 text-[#f1d285]">{item.icon}</span>
                <span>
                  <span className="font-medium text-[#f1d285]">{item.title}</span>
                  <span className="mt-0.5 block text-xs leading-relaxed text-slate-400">{item.description}</span>
                </span>
              </li>
            ))}
          </ul>
        </details>
      </div>

    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
      className="theme-panel hidden p-6 md:block md:p-8"
    >
      <div className="mb-8">
        <div className="flex items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-3">
            <div className="h-12 w-12 rounded-xl bg-gradient-to-r from-yellow-500/20 to-amber-500/20 border border-yellow-500/30 flex items-center justify-center">
              <svg className="w-6 h-6 text-yellow-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
            <div>
              <p className="theme-kicker mb-1">
                {t("header.label")}
              </p>
              <h2 className="text-2xl md:text-3xl font-bold text-slate-50">
                {t("header.title")}
              </h2>
            </div>
          </div>
          <div className="hidden md:flex items-center gap-2 text-xs">
            <div
              className={`theme-chip ${
                isProcessing ? "theme-chip--gold" : "theme-chip--gold"
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  isProcessing ? "bg-yellow-300 animate-pulse" : "bg-emerald-400"
                }`}
              />
              {isProcessing ? t("status.processing") : t("status.ready")}
            </div>
          </div>
        </div>

      </div>

      {/* Stats cards */}
      <div className="mb-8 grid grid-cols-1 gap-5 md:grid-cols-3">
        {/* Royalty Share */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.05 }}
          className="theme-card-compact p-5"
        >
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-sm font-semibold text-amber-200">
              {t("stats.royaltyShare")}
            </h3>
            <div className="theme-chip theme-chip--gold text-[0.65rem]">
              {t("stats.active")}
            </div>
          </div>
          <div className="space-y-3">
            <div>
              <div className="text-xs text-slate-400 mb-1">
                {t("stats.currentShare")}
              </div>
              <div className="text-2xl font-bold text-amber-200">
                {royaltyPercent.toFixed(2)}%
              </div>
              <div className="text-xs text-slate-500">
                {t("stats.activeShare")}
              </div>
            </div>
          </div>
        </motion.div>

        {/* Available Royalty */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.1 }}
          className="theme-card-compact p-5"
        >
          <h3 className="text-sm font-semibold text-amber-200 mb-3">
            {t("stats.availableRoyalty")}
          </h3>

          <div className="space-y-4">
            {hasV3Royalty ? (
              <div>
                <div className="text-2xl font-bold text-amber-200 tabular-nums">
                  ${v3ClaimableValue.toFixed(2)}
                </div>
                <div className="text-xs text-slate-500">
                  {t("stats.fromRecent")}
                </div>
              </div>
            ) : (
              <div className="text-center py-4">
                <div className="text-2xl font-bold text-slate-400 mb-1">
                  $0.00
                </div>
                <div className="text-xs text-slate-500">
                  {t("stats.noRoyalty")}
                </div>
              </div>
            )}
          </div>
        </motion.div>

        {/* Total Claimed */}
        <StatTile
          label={t("stats.totalClaimed")}
          value={totalClaimed}
          prefix="$"
          accent="gold"
          decimals={2}
          sublabel={t("stats.claimedDescription")}
          className="!p-5"
          icon={
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          }
        />
      </div>

      {/* Last package */}
      {userData?.exists && lastPackageAt !== undefined && (
        <div className="theme-card-compact mb-8 flex items-center justify-between gap-4 p-4">
          <span className="text-sm text-slate-400">{t("stats.lastPackage")}</span>
          <span className="text-sm font-semibold text-amber-200 tabular-nums">
            {lastPackageAt
              ? new Date(lastPackageAt * 1000).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" })
              : t("stats.noPackageYet")}
          </span>
        </div>
      )}

      {/* Claim Buttons */}
      <div className="space-y-4">
        {/* Current Royalty Claim */}
        {hasV3Royalty && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35 }}
            className="theme-card p-5"
          >
            <div className="flex flex-col md:flex-row items-center justify-between gap-4">
              <div className="flex-1">
                <div className="flex items-center gap-3 mb-2">
                  <div className="h-10 w-10 rounded-xl bg-gradient-to-r from-yellow-500/20 to-amber-500/20 border border-yellow-500/30 flex items-center justify-center">
                    <svg className="w-5 h-5 text-yellow-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v13m0-13V6a2 2 0 112 2h-2zm0 0V5.5A2.5 2.5 0 109.5 8H12zm-7 4h14M5 12a2 2 0 110-4h14a2 2 0 110 4M5 12v7a2 2 0 002 2h10a2 2 0 002-2v-7" />
                    </svg>
                  </div>
                  <div>
                    <h4 className="font-semibold text-amber-100">
                      Current Royalty
                    </h4>
                    <p className="text-sm text-amber-200/80">
                      Current Rico Matrix royalty
                    </p>
                  </div>
                </div>
                <p className="text-xs text-slate-400">
                  {isHubChain
                    ? "Claim the royalty currently available."
                    : "Switch to BSC to claim this royalty."}
                </p>
                {royaltyPayoutTokens && royaltyPayoutTokens.length > 1 && (
                  <label className="mt-3 flex flex-col gap-1 max-w-[180px]">
                    <span className="text-[0.65rem] font-medium uppercase tracking-wide text-slate-400">
                      Payout Token
                    </span>
                    <select
                      value={selectedRoyaltyPayoutTokenAddress}
                      onChange={(event) =>
                        setSelectedRoyaltyPayoutTokenAddress(
                          event.target.value as `0x${string}`
                        )
                      }
                      disabled={isProcessing}
                      className="theme-input !min-h-0 rounded-lg px-2.5 py-2 text-xs font-semibold"
                    >
                      {royaltyPayoutTokens.map((token) => (
                        <option key={token.address} value={token.address}>
                          {token.symbol}
                        </option>
                      ))}
                    </select>
                    <span className="text-[0.65rem] text-slate-500">
                      Falls back to USDT if this token's vault balance is too low.
                    </span>
                  </label>
                )}
              </div>
              <div className="text-center">
                <div className="text-2xl md:text-3xl font-bold text-amber-200 mb-1 tabular-nums">
                  ${v3ClaimableValue.toFixed(2)}
                </div>
                <button
                  onClick={handleClaimRoyaltyV3}
                  disabled={!canClaimV3 || isProcessing}
                  className={`mt-3 flex items-center justify-center gap-2 rounded-xl px-6 py-3 text-base font-bold transition-all relative overflow-hidden group
                    ${
                      canClaimV3 && !isProcessing
                        ? "theme-button-primary"
                        : "cursor-not-allowed border border-slate-700 bg-slate-900/80 text-slate-500"
                    }
                  `}
                >
                  <div className="absolute inset-0 -translate-x-full group-hover:translate-x-0 transition-transform duration-700 bg-gradient-to-r from-transparent via-white/20 to-transparent"></div>
                  {isProcessing ? (
                    <span className="relative z-10">Processing...</span>
                  ) : (
                    <span className="relative z-10">
                      {isHubChain ? "Claim Royalty" : "Switch to BSC to Claim"}
                    </span>
                  )}
                </button>
              </div>
            </div>
          </motion.div>
        )}

        {/* No Royalty Available */}
        {!hasV3Royalty && (
          <div className="theme-panel-soft p-6 text-center">
            <div className="h-16 w-16 rounded-full bg-gradient-to-r from-slate-700/50 to-slate-800/50 border border-slate-600/50 flex items-center justify-center mx-auto mb-4">
              <svg className="w-8 h-8 text-slate-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
              </svg>
            </div>
            <h4 className="text-lg font-semibold text-slate-300 mb-2">
              {t(ROYALTY_CLAIMS_DISABLED ? "claims.disabled.title" : "claims.none.title")}
            </h4>
            <p className="text-sm text-slate-400 mb-4">
              {t(ROYALTY_CLAIMS_DISABLED ? "claims.disabled.description" : "claims.none.description")}
            </p>
            <div className="text-xs text-slate-500 max-w-md mx-auto">
              {t(ROYALTY_CLAIMS_DISABLED ? "claims.disabled.hint" : "claims.none.hint")}
            </div>
          </div>
        )}
      </div>

      {/* Info box */}
      <div className="theme-panel-soft mt-8 p-6">
        <div className="mb-4 flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-gradient-to-r from-amber-500/20 to-orange-500/20 border border-amber-500/30 flex items-center justify-center">
            <svg className="w-5 h-5 text-amber-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </div>
          <div>
            <h4 className="text-lg font-semibold text-amber-200">
              {t("info.title")}
            </h4>
            <p className="text-sm text-slate-400">
              {t("info.subtitle")}
            </p>
          </div>
        </div>

          <ul className="space-y-3 text-sm text-slate-300">
            {infoItems.map((item, index) => (
              <li className="flex items-start gap-3" key={index}>
                <div className="h-8 w-8 rounded-lg bg-gradient-to-r from-amber-500/20 to-orange-500/20 border border-amber-500/30 flex items-center justify-center flex-shrink-0">
                  <span className="text-amber-400">{item.icon}</span>
                </div>
                <div>
                  <span className="font-medium text-amber-200">{item.title}</span>
                  <p className="mt-1 text-slate-400">{item.description}</p>
                </div>
              </li>
            ))}
          </ul>
      </div>
    </motion.div>
    </>
  );
};
