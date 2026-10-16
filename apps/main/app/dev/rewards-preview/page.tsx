"use client";

import { useCallback, useState } from "react";
import { notFound } from "next/navigation";
import { toast } from "sonner";

import { Header } from "../../../components/Navigation/AppHeader";
import { StakePromptModal } from "@rico-matrix/ui";
import { STAKING_APP_URL } from "@rico-matrix/contracts";

import { RewardsView, type RewardsViewProps } from "../../../components/Rewards/RewardsView";
import type { ThroneRecord } from "../../../hooks/useRicoRewards";

/**
 * Development-only preview of the rewards page with fixture data.
 * 404s in production builds.
 */
const ME = "0x2f6a8b9c1d4e7f0a3b6c9d2e5f8a1b4c7d0e3f6a" as `0x${string}`;
const previewOnly = () => toast.info("Preview only — no transaction sent.");

const LEADERS: ThroneRecord[] = Array.from({ length: 23 }, (_, i) => ({
  winner: (i % 5 === 2 ? ME : `0x${(i * 7919 + 4051).toString(16).padStart(40, "a")}`) as `0x${string}`,
  milestoneUSD: String(1_000 + (i % 6) * 1_000),
  rewardRico: "5000",
  timestamp: 1_786_000_000 + i * 86_400 * 3,
}));

export default function RewardsPreviewPage() {
  const [scenario, setScenario] = useState<"active" | "fresh" | "short">("active");
  const [showStakePrompt, setShowStakePrompt] = useState(false);

  const fetchThroneRecords = useCallback(
    async (offset: number, limit: number) => ({
      records: LEADERS.slice(offset, offset + limit),
      total: LEADERS.length,
    }),
    [],
  );

  if (process.env.NODE_ENV === "production") notFound();

  const fresh = scenario === "fresh";
  const props: RewardsViewProps = {
    address: ME,
    isConnected: true,
    isHubChain: true,
    pendingAction: null,
    cashbackPercent: 20,
    firstMilestoneUSD: "1000",
    milestoneStepUSD: "1000",
    throneRewardRico: "5000",
    globalStats: {
      active: true,
      activatedAt: 1_786_000_000,
      totalFundedRico: "10000000",
      totalAccruedRico: "2140000",
      totalClaimedRico: "1680500",
      outstandingDebtRico: "459500",
      poolBalanceRico: scenario === "short" ? "210000" : "8319500",
      throneCount: 23,
      volumeCreditedUSD: "412880",
    },
    breakdown: {
      personalSpendUSD: fresh ? "300" : "1000",
      matrixEarnedUSD: fresh ? "0" : "2720",
      backfilledUSD: fresh ? "0" : "500",
      totalVolumeUSD: fresh ? "300" : "4220",
      creditedVolumeUSD: fresh ? "0" : "2600",
      unsyncedUSD: fresh ? "300" : "1620",
      pendingRico: fresh ? "6000" : "42400",
      claimableNowRico: fresh ? "6000" : "42400",
      claimedRico: fresh ? "0" : "62000",
      thronesWon: fresh ? 0 : 2,
      nextMilestoneUSD: fresh ? "1000" : "5000",
    },
    hasUnsyncedVolume: true,
    canClaim: true,
    isPoolUnderfunded: scenario === "short",
    poolShortfallRico: "249500",
    hasBackfillRoot: true,
    hasClaimedBackfill: false,
    fetchThroneRecords,
    backfill: fresh ? null : { volumeUSD: "1250", onClaim: previewOnly },
    onSync: previewOnly,
    onClaim: previewOnly,
  };

  return (
    <>
      <Header />
      <div className="theme-shell theme-page-shell">
        <div className="theme-container px-4 sm:px-6 lg:px-8">
          <div className="mx-auto mb-4 flex max-w-7xl flex-wrap items-center justify-center gap-2 rounded-lg border border-dashed border-white/15 px-3 py-2 font-mono text-[11px] text-white/60">
            DEV PREVIEW · scenario:
            {(["active", "fresh", "short"] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setScenario(s)}
                className={`rounded px-2 py-0.5 !font-mono ${s === scenario ? "bg-[#e8b64c] text-black" : "bg-white/10"}`}
              >
                {s}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setShowStakePrompt(true)}
            className="mx-auto mb-4 block rounded px-2 py-0.5 !font-mono text-[11px] bg-white/10 text-white/70"
          >
            preview: stake prompt after claim
          </button>
          <RewardsView {...props} />
          <StakePromptModal
            open={showStakePrompt}
            onClose={() => setShowStakePrompt(false)}
            claimed="42,400.00"
            ctaHref={STAKING_APP_URL}
            ctaExternal
          />
        </div>
      </div>
    </>
  );
}
