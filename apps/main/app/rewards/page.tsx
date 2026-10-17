"use client";

import { IS_REWARD_V2_LIVE } from "@rico-matrix/contracts";

import { Header } from "../../components/Navigation/AppHeader";
import { RewardsPanel } from "../../components/Rewards/RewardsPanel";

export default function RewardsPage() {
  return (
    <>
      <Header />
      <div className="theme-shell theme-page-shell">
        <div className="theme-container px-4 sm:px-6 lg:px-8">
          {IS_REWARD_V2_LIVE ? (
            // The view carries its own heading.
            <RewardsPanel />
          ) : (
            <div className="mx-auto mb-10 max-w-4xl text-center md:mb-12">
              <p className="theme-kicker justify-center mb-3">Rico Rewards</p>
              <h1 className="theme-title mb-3 text-3xl md:text-4xl">Rewards are not live yet</h1>
              <p className="theme-copy mx-auto max-w-2xl text-sm md:text-base">
                $RICO cashback opens here once the reward engine is connected.
              </p>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
