"use client";

import { useMemo } from "react";
import { notFound } from "next/navigation";
import { toast } from "sonner";
import { useNowSeconds } from "@rico-matrix/ui";

import { Header } from "@/components/Navigation/AppHeader";
import { LegacyStakingView } from "@/components/LegacyStaking/LegacyStakingView";
import type { LegacyPosition } from "@/components/LegacyStaking/useLegacyStaking";

/**
 * Development-only preview of the staking page against the current contract,
 * with fixture positions. 404s in production builds.
 */
const E18 = BigInt(10) ** BigInt(18);
const rico = (n: number) => BigInt(n) * E18;
const DAY = 86_400;
const previewOnly = () => toast.info("Preview only — no transaction sent.");

const fixtures = (now: number): LegacyPosition[] => [
  { index: 0, amount: rico(50_000), startTime: now - 400 * DAY, duration: 365 * DAY, apyPercent: 110, bonus: rico(500), isActive: true, pendingReward: rico(312) },
  { index: 1, amount: rico(20_000), startTime: now - 60 * DAY, duration: 180 * DAY, apyPercent: 35, bonus: rico(200), isActive: true, pendingReward: rico(41) },
  { index: 2, amount: rico(2_500), startTime: now - 12 * DAY, duration: 30 * DAY, apyPercent: 5, bonus: BigInt(0), isActive: true, pendingReward: rico(1) },
  { index: 3, amount: rico(8_000), startTime: now - 500 * DAY, duration: 180 * DAY, apyPercent: 35, bonus: BigInt(0), isActive: false, pendingReward: BigInt(0) },
];

export default function LegacyStakingPreviewPage() {
  const now = useNowSeconds();
  const hour = Math.floor(now / 3600);
  const positions = useMemo(() => (hour > 0 ? fixtures(hour * 3600) : []), [hour]);

  if (process.env.NODE_ENV === "production") notFound();

  return (
    <>
      <Header />
      <div className="theme-shell theme-page-shell">
        <div className="theme-container px-4 sm:px-6 lg:px-8">
          <p className="mx-auto mb-4 max-w-7xl rounded-lg border border-dashed border-white/15 px-3 py-2 text-center font-mono text-[11px] text-white/60">
            DEV PREVIEW · current staking contract · fixture data · owner tools shown
          </p>
          <LegacyStakingView
            connected
            wrongChain={false}
            pending={null}
            positions={positions}
            positionsLoading={hour === 0}
            isOwner
            owner="0x268e01C3E70AA43aEa2B9879B6137Ca9d5A63405"
            paused={false}
            minStakeHolder={rico(1_000)}
            totalStaked={rico(723_126)}
            totalBurned={rico(4_210)}
            totalPenaltyDistributed={rico(3_900)}
            contractBalance={rico(1_250_000)}
            stakedByUser={rico(72_500)}
            karma={rico(4_200)}
            balance={rico(18_400)}
            allowance={BigInt(0)}
            reader={{ exists: true, track1Unlocked: 6, track2Unlocked: 4, ricoShouldHave: (rico(12_000)).toString(), ricoSent: (rico(8_500)).toString() }}
            migrateHref="/migrate"
            onRefresh={previewOnly}
            onApprove={previewOnly}
            onStake={previewOnly}
            onUnstake={previewOnly}
            onRestake={previewOnly}
            ownerActions={{
              fundRewardPool: previewOnly,
              setPaused: previewOnly,
              recoverToken: previewOnly,
              transferOwnership: previewOnly,
              renounceOwnership: previewOnly,
            }}
          />
        </div>
      </div>
    </>
  );
}
