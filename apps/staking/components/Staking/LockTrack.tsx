"use client";

import { PanelTrack, type PanelTrackTone } from "@rico-matrix/ui";

import type { Milestone } from "./stakingMath";

const TONE: Record<Milestone["status"], PanelTrackTone> = {
  settled: "done",
  earned: "ready",
  accruing: "active",
  upcoming: "pending",
};

/**
 * The lock timeline: a lock-start node, one node per milestone ending at
 * unlock, and a "now" marker while the lock is running.
 */
export const LockTrack = ({
  milestones,
  elapsed,
  unlocked,
}: {
  milestones: Milestone[];
  /** 0–1 share of the lock served. */
  elapsed: number;
  unlocked: boolean;
}) => {
  const count = milestones.length;
  return (
    <PanelTrack
      progress={elapsed}
      // Keep the marker clear of the start node.
      marker={unlocked ? null : Math.min(1, Math.max(0.06, elapsed))}
      nodes={[
        { label: "IN", at: 0, tone: "start", title: "Lock start" },
        ...milestones.map((m, i) => ({
          label: m.label,
          at: (i + 1) / count,
          tone: i === count - 1 && unlocked ? ("final" as const) : TONE[m.status],
          title: `${m.label}: ${m.status}`,
        })),
      ]}
    />
  );
};
