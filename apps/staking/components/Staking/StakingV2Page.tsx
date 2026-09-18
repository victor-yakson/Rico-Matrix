"use client";

import { RICO_STAKING_V2_ADDRESS } from "@rico-matrix/contracts";

import { Header } from "@/components/Navigation/AppHeader";
import { MigrationCallout } from "@/components/Migration/MigrationCallout";

import { StakingDashboard } from "./StakingDashboard";
import { useStakingV2 } from "./useStakingV2";

/** The staking page when RicoStakingV2 is live — wires the hook to the UI. */
export const StakingV2Page = () => {
  const s = useStakingV2();

  return (
    <>
      <Header />
      <div className="theme-shell theme-page-shell">
        <div className="theme-container px-4 sm:px-6 lg:px-8">
          <MigrationCallout className="mx-auto mb-6 max-w-7xl" />
          <StakingDashboard
            connected={s.isConnected}
            wrongChain={!s.isHubChain}
            loading={s.isLoading}
            paused={s.paused}
            plans={s.plans}
            positions={s.positions}
            claimInterval={s.claimInterval}
            balance={s.balance}
            allowance={s.allowance}
            minStake={s.minStake}
            owedRewards={s.owedRewards}
            totalStaked={s.totalStaked}
            rewardPool={s.rewardPool}
            pendingAction={s.pending}
            explorerUrl={`https://bscscan.com/address/${RICO_STAKING_V2_ADDRESS}`}
            onApprove={(amount) => void s.actions.approve(amount)}
            onStake={(amount, duration) => void s.actions.stake(amount, duration)}
            onClaim={(i) => void s.actions.claim(i)}
            onClaimAll={() => void s.actions.claimAll()}
            onClaimOwed={() => void s.actions.claimOwed()}
            onUnstake={(i) => void s.actions.unstake(i)}
            onRestake={(i, d) => void s.actions.restake(i, d)}
          />
        </div>
      </div>
    </>
  );
};
