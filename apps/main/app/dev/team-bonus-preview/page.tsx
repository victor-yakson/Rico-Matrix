"use client";

import { useState } from "react";
import { notFound } from "next/navigation";
import { toast } from "sonner";

import { Header } from "../../../components/Navigation/AppHeader";
import { TeamBonusView } from "../../../components/TeamBonus/TeamBonusView";
import type { TeamBonusState, TeamRank } from "../../../hooks/useTeamBonus";

/**
 * Development-only preview of the team bonus page with fixture data.
 * 404s in production builds.
 */
const RANKS: [number, number, number][] = [
  [15_000, 50, 1_000],
  [75_000, 400, 3_500],
  [200_000, 1_500, 10_000],
  [500_000, 5_000, 35_000],
  [2_000_000, 20_000, 100_000],
  [10_000_000, 50_000, 400_000],
  [25_000_000, 145_000, 1_000_000],
  [400_000_000, 1_000_000, 5_000_000],
];

export default function TeamBonusPreviewPage() {
  const [scenario, setScenario] = useState<"eligible" | "building" | "pending">("eligible");
  if (process.env.NODE_ENV === "production") notFound();

  const legPts = scenario === "building" ? [9_400, 2_100, 650] : [6_200, 5_800, 4_900];
  const total = legPts.reduce((a, b) => a + b, 0);
  const ranks: TeamRank[] = RANKS.map(([target, usdtReward, ricoReward], i) => {
    const cap = target * (legPts.length <= 1 ? 0.6 : 0.4);
    const qualified = legPts.reduce((s, p) => s + Math.min(p, cap), 0);
    return {
      id: i + 1,
      targetUSD: String(target),
      usdtReward: String(usdtReward),
      ricoReward: String(ricoReward),
      active: true,
      qualifiedUSD: String(qualified),
      progress: Math.min(1, qualified / target),
      eligible: qualified >= target,
      status: i === 0 && scenario === "pending" ? "PENDING" : "NONE",
      choice: "CASH",
      appliedAt: 0,
      settledAt: 0,
    };
  });
  const nextRank = ranks.find((r) => r.status !== "SETTLED") ?? null;

  const props: TeamBonusState = {
    address: "0x2f6a8b9c1d4e7f0a3b6c9d2e5f8a1b4c7d0e3f6a",
    isConnected: true,
    isHubChain: true,
    paused: false,
    careerBonusBps: 400,
    teamBonusPoolUSD: "1840.5",
    totalPointsUSD: String(total),
    teamSize: 46,
    teamVolumeUSD: String(total),
    legs: legPts.map((p, i) => ({
      address: `0x${(i * 7919 + 4051).toString(16).padStart(40, "a")}` as `0x${string}`,
      pointsUSD: String(p),
      share: p / total,
    })),
    legCapUSD: String((nextRank ? Number(nextRank.targetUSD) : 0) * 0.4),
    generations: [
      { generation: 1, licenses: 3, volumeUSD: String(total * 0.45) },
      { generation: 2, licenses: 11, volumeUSD: String(total * 0.3) },
      { generation: 3, licenses: 32, volumeUSD: String(total * 0.25) },
    ],
    ranks,
    nextRank,
    pendingAction: null,
    applyForRank: async () => {
      toast.info("Preview only — no transaction sent.");
      return null;
    },
    refetchAll: async () => {},
  };

  return (
    <>
      <Header />
      <div className="theme-shell theme-page-shell">
        <div className="theme-container px-4 sm:px-6 lg:px-8">
          <div className="mx-auto mb-4 flex max-w-6xl flex-wrap items-center justify-center gap-2 rounded-lg border border-dashed border-white/15 px-3 py-2 font-mono text-[11px] text-white/60">
            DEV PREVIEW · scenario:
            {(["eligible", "building", "pending"] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setScenario(s)}
                className={s === scenario ? "rounded bg-white/15 px-2 py-0.5 text-white" : "px-2 py-0.5"}
              >
                {s}
              </button>
            ))}
          </div>
          <TeamBonusView {...props} />
        </div>
      </div>
    </>
  );
}
