"use client";

import { useMemo } from "react";
import { notFound } from "next/navigation";
import { toast } from "sonner";

import { Header } from "@/components/Navigation/AppHeader";
import { StakingDashboard } from "@/components/Staking/StakingDashboard";
import { useNow } from "@/components/Staking/primitives";
import { DAY_SECONDS, YEAR_SECONDS } from "@/components/Staking/stakingMath";

/**
 * Development-only preview of the new staking dashboard with fixture
 * positions — the live page needs a deployed RicoStakingV2 and a connected
 * wallet before it shows anything. 404s in production builds.
 */
const E18 = BigInt(10) ** BigInt(18);
const rico = (n: number) => BigInt(n) * E18;

const PLANS = [
  { duration: YEAR_SECONDS, apyBps: 2_500 },
  { duration: 3 * YEAR_SECONDS, apyBps: 8_500 },
  { duration: 5 * YEAR_SECONDS, apyBps: 15_000 },
];

const fixtures = (now: number) => {
  const ago = (days: number) => now - days * DAY_SECONDS;
  return [
    {
      // 5-year plan, one year settled, claimed 10 days ago
      index: 0,
      amount: rico(250_000),
      startTime: ago(405),
      duration: 5 * YEAR_SECONDS,
      accruedUntil: ago(10),
      lastClaimAt: ago(10),
      apyBps: 15_000,
      bonusBps: 0,
      isActive: true,
      legacyTerms: false,
    },
    {
      // 1-year plan, never claimed — claim is ready
      index: 1,
      amount: rico(40_000),
      startTime: ago(200),
      duration: YEAR_SECONDS,
      accruedUntil: ago(200),
      lastClaimAt: ago(200),
      apyBps: 2_500,
      bonusBps: 0,
      isActive: true,
      legacyTerms: false,
    },
    {
      // migrated legacy 180-day lock with the 1% size bonus
      index: 2,
      amount: rico(20_000),
      startTime: ago(150),
      duration: 180 * DAY_SECONDS,
      accruedUntil: ago(20),
      lastClaimAt: ago(20),
      apyBps: 3_500,
      bonusBps: 100,
      isActive: true,
      legacyTerms: true,
    },
    {
      // 1-year plan that has ended — ready to withdraw
      index: 3,
      amount: rico(12_500),
      startTime: ago(372),
      duration: YEAR_SECONDS,
      accruedUntil: ago(12),
      lastClaimAt: ago(12),
      apyBps: 2_500,
      bonusBps: 0,
      isActive: true,
      legacyTerms: false,
    },
  ];
};

const previewOnly = () => toast.info("Preview only — no transaction sent.");

export default function StakingPreviewPage() {
  // Anchored to the start of the current hour so the fixtures stay put while
  // the dashboard's own clock ticks, and are only built once the client clock
  // is available (useNow returns 0 during server render).
  const now = useNow();
  const hour = Math.floor(now / 3600);
  const positions = useMemo(() => (hour > 0 ? fixtures(hour * 3600) : null), [hour]);

  if (process.env.NODE_ENV === "production") notFound();

  return (
    <>
      <Header />
      <div className="theme-shell theme-page-shell">
        <div className="theme-container px-4 sm:px-6 lg:px-8">
          <p className="mx-auto mb-4 max-w-6xl rounded-lg border border-dashed border-white/15 px-3 py-2 text-center font-mono text-[11px] text-white/60">
            DEV PREVIEW · fixture data · nothing here touches the chain
          </p>
          <StakingDashboard
            connected
            wrongChain={false}
            loading={positions === null}
            paused={false}
            plans={PLANS}
            positions={positions ?? []}
            balance={rico(83_420)}
            allowance={BigInt(0)}
            minStake={E18}
            owedRewards={BigInt(0)}
            totalStaked={rico(4_812_000)}
            rewardPool={rico(18_500_000)}
            pendingAction={null}
            explorerUrl="https://bscscan.com"
            onApprove={previewOnly}
            onStake={previewOnly}
            onClaim={previewOnly}
            onClaimAll={previewOnly}
            onClaimOwed={previewOnly}
            onUnstake={previewOnly}
            onRestake={previewOnly}
          />
        </div>
      </div>
    </>
  );
}
