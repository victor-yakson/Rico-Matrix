"use client";

import { useEffect, useState } from "react";
import { formatUnits } from "viem";

import { useRicoRewards } from "../../hooks/useRicoRewards";
import { RewardsView } from "./RewardsView";

/** Merkle proofs for volume the old engine's relayer never recorded. */
type BackfillEntry = { volumeUSD: string; proof: `0x${string}`[] };
type BackfillFile = Record<string, BackfillEntry>;

/** Wires RicoRewardEngineV2 to the rewards view. */
export const RewardsPanel = () => {
  const rewards = useRicoRewards();
  const { address, hasBackfillRoot, hasClaimedBackfill } = rewards;

  // The repair list is a static file published alongside the root. Only
  // fetched once a root exists on-chain; absence is the normal case.
  const [backfillFile, setBackfillFile] = useState<BackfillFile | null>(null);

  useEffect(() => {
    if (!hasBackfillRoot) return;
    let cancelled = false;
    fetch("/rewards-backfill.json")
      .then((r) => (r.ok ? (r.json() as Promise<BackfillFile>) : ({} as BackfillFile)))
      .catch(() => ({}) as BackfillFile)
      .then((parsed) => {
        if (!cancelled) setBackfillFile(parsed);
      });
    return () => {
      cancelled = true;
    };
  }, [hasBackfillRoot]);

  const entry = address && backfillFile ? backfillFile[address.toLowerCase()] : undefined;
  const backfill =
    hasBackfillRoot && !hasClaimedBackfill && entry
      ? {
          volumeUSD: formatUnits(BigInt(entry.volumeUSD), 18),
          onClaim: () => void rewards.claimBackfill(BigInt(entry.volumeUSD), entry.proof),
        }
      : null;

  return (
    <RewardsView
      {...rewards}
      backfill={backfill}
      onSync={() => void rewards.syncMyRewards()}
      onClaim={() => void rewards.claimRewards()}
    />
  );
};
