"use client";

import { Header } from "@/components/Navigation/AppHeader";
import { MigrationCallout } from "@/components/Migration/MigrationCallout";

import { LegacyStakingView } from "./LegacyStakingView";
import { useLegacyStaking } from "./useLegacyStaking";

/** The staking page against the current contract, in the new design. */
export const LegacyStakingPage = () => {
  const s = useLegacyStaking();

  return (
    <>
      <Header />
      <div className="theme-shell theme-page-shell">
        <div className="theme-container px-4 sm:px-6 lg:px-8">
          <MigrationCallout className="mx-auto mb-6 max-w-7xl" />
          <LegacyStakingView
            connected={s.isConnected}
            wrongChain={!s.isHubChain}
            pending={s.pending}
            positions={s.positions}
            positionsLoading={s.positionsLoading}
            isOwner={s.isOwner}
            owner={s.owner}
            paused={s.paused}
            minStakeHolder={s.minStakeHolder}
            totalStaked={s.totalStaked}
            totalBurned={s.totalBurned}
            totalPenaltyDistributed={s.totalPenaltyDistributed}
            contractBalance={s.contractBalance}
            stakedByUser={s.stakedByUser}
            karma={s.karma}
            balance={s.balance}
            allowance={s.allowance}
            reader={s.reader}
            migrateHref="/migrate"
            onRefresh={() => void s.refetch()}
            onApprove={() => void s.actions.approve()}
            onStake={(amount, days) => void s.actions.stake(amount, days)}
            onUnstake={(i) => void s.actions.unstake(i)}
            onRestake={(i, days) => void s.actions.restake(i, days)}
            ownerActions={{
              fundRewardPool: (a) => void s.actions.fundRewardPool(a),
              setPaused: (p) => void s.actions.setPaused(p),
              recoverToken: (t, a) => void s.actions.recoverToken(t, a),
              transferOwnership: (to) => void s.actions.transferOwnership(to),
              renounceOwnership: () => void s.actions.renounceOwnership(),
            }}
          />
        </div>
      </div>
    </>
  );
};
