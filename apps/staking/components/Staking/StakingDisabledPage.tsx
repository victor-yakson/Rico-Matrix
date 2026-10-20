"use client";

import { PanelCard, PanelNotice } from "@rico-matrix/ui";

import { Header } from "@/components/Navigation/AppHeader";

/** Shown in place of the staking dashboard while staking is switched off. */
export const StakingDisabledPage = () => (
  <>
    <Header />
    <div className="theme-shell theme-page-shell">
      <div className="theme-container px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl space-y-5">
          <PanelNotice tone="gold">
            <b>Staking is currently disabled.</b> New stakes, claims, unstakes and restakes are
            switched off in this app until further notice.
          </PanelNotice>
          <PanelCard className="px-6 py-12 text-center">
            <p className="text-[15px] font-semibold text-white/90">Staking is paused</p>
            <p className="mt-1 text-[13px] text-[#8b8f98]">
              Your RICO and any existing positions are not affected. Check back here for updates.
            </p>
          </PanelCard>
        </div>
      </div>
    </div>
  </>
);
