"use client";

import { useEffect, useState } from "react";
import { useAccount } from "wagmi";

import { useReaderSummary } from "./readerSummary";

/**
 * Migration gate: a reader must unlock at least one further chapter — on
 * either track — before they may migrate.
 *
 * `/chapter-baselines.json` records every reader's x3 and x6 high-water marks
 * at the cutoff block. The live figures come from the Hub, and the gate opens
 * once either has moved.
 *
 * **This is a funnel, not a control.** The migrator contracts are public and
 * know nothing about chapters, so anyone calling them directly bypasses this
 * entirely. It shapes the journey for people using the site; it does not
 * enforce anything on-chain.
 */
export const TOP_CHAPTER = 12;

export type ChapterGate = {
  loading: boolean;
  /** The baseline file loaded and a wallet is connected. */
  active: boolean;
  /** Chapters held at the cutoff: [x3, x6]. */
  baseline: readonly [number, number];
  /** Chapters held now: [x3, x6]. */
  current: readonly [number, number];
  /** Migration is allowed. */
  passed: boolean;
  /**
   * Already at the top of both tracks at the cutoff, so advancing is
   * impossible. Exempt, or these readers could never migrate at all.
   */
  exempt: boolean;
  /** What to unlock next on each track, or null where the track is maxed. */
  nextX3: number | null;
  nextX6: number | null;
};

type BaselineFile = {
  block?: number;
  chapters?: Record<string, [number, number]>;
};

const EMPTY: ChapterGate = {
  loading: true,
  active: false,
  baseline: [0, 0],
  current: [0, 0],
  passed: false,
  exempt: false,
  nextX3: 1,
  nextX6: 1,
};

/** Fetched once per page load and shared — it is a static file. */
let cached: BaselineFile | null = null;
let inFlight: Promise<BaselineFile> | null = null;

const loadBaselines = (): Promise<BaselineFile> => {
  if (cached) return Promise.resolve(cached);
  if (!inFlight) {
    inFlight = fetch("/chapter-baselines.json")
      .then((r) => (r.ok ? (r.json() as Promise<BaselineFile>) : ({} as BaselineFile)))
      .catch(() => ({}) as BaselineFile)
      .then((parsed) => {
        cached = parsed;
        return parsed;
      });
  }
  return inFlight;
};

export const useChapterGate = (): ChapterGate => {
  const { address } = useAccount();
  const { summary, isLoading: summaryLoading } = useReaderSummary(address);
  const [file, setFile] = useState<BaselineFile | null>(cached);

  useEffect(() => {
    let cancelled = false;
    loadBaselines().then((parsed) => {
      if (!cancelled) setFile(parsed);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  if (!file || summaryLoading) return EMPTY;

  // No baseline file published: do not gate at all, rather than locking
  // everyone out because a static asset failed to deploy.
  const table = file.chapters;
  if (!table || !address) {
    return { ...EMPTY, loading: false, active: false, passed: true };
  }

  // Absent from the file means they had unlocked nothing at the cutoff, so
  // any chapter counts as advancement.
  const baseline = (table[address.toLowerCase()] ?? [0, 0]) as readonly [number, number];
  const current = [summary.track1Unlocked, summary.track2Unlocked] as const;

  const exempt = baseline[0] >= TOP_CHAPTER && baseline[1] >= TOP_CHAPTER;
  const advanced = current[0] > baseline[0] || current[1] > baseline[1];

  return {
    loading: false,
    active: true,
    baseline,
    current,
    exempt,
    passed: exempt || advanced,
    nextX3: baseline[0] >= TOP_CHAPTER ? null : baseline[0] + 1,
    nextX6: baseline[1] >= TOP_CHAPTER ? null : baseline[1] + 1,
  };
};
