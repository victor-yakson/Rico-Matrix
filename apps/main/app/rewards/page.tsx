"use client";

import { IS_REWARD_V2_LIVE } from "@rico-matrix/contracts";

import { Header } from "../../components/Navigation/AppHeader";
import { GiveawayPool } from "../../components/Giveaway/GiveawayPool";
import { RewardsPanel } from "../../components/Rewards/RewardsPanel";
import { MigrationBanner } from "../../components/Migration/MigrationBanner";

export default function RewardsPage() {
  // Cutover switch. Until NEXT_PUBLIC_RICO_REWARD_ENGINE_V2_ADDRESS is set the
  // page keeps rendering the legacy giveaway engine, so deploying the new
  // contracts and pointing the front end at them stay separate steps.
  const isV2 = IS_REWARD_V2_LIVE;

  return (
    <>
      <Header />
      <div className="theme-shell theme-page-shell">
        <div className="theme-container px-4 sm:px-6 lg:px-8">
          {/* Rewards are paid in the new $RICO, so anyone still holding the
              legacy token needs the migration prompt right here. */}
          <MigrationBanner className="mx-auto mb-6 max-w-7xl" />

          {isV2 ? (
            // The new view carries its own heading.
            <RewardsPanel />
          ) : (
            <>
              <div className="mx-auto mb-10 max-w-4xl text-center md:mb-12">
                <p className="theme-kicker justify-center mb-3">Rico Rewards</p>
                <h1 className="theme-title mb-3 text-3xl md:text-4xl">Claim Your $RICO Rewards</h1>
                <p className="theme-copy mx-auto max-w-2xl text-sm md:text-base">
                  Sync your Hub history, track your Game of Thrones milestones, and claim promotional $RICO
                  cashback and referral bonuses.
                </p>
              </div>
              <GiveawayPool />
            </>
          )}
        </div>
      </div>
    </>
  );
}
