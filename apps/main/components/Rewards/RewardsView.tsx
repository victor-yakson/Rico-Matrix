"use client";

import { useState } from "react";
import {
  MicroLabel,
  PanelBand,
  PanelCard,
  PanelDetails,
  PanelEmpty,
  PanelNotice,
  PanelPageHeading,
  PanelRow,
  PanelTile,
  SplitActions,
  cx,
} from "@rico-matrix/ui";

import type { useRicoRewards } from "../../hooks/useRicoRewards";

type RewardsState = ReturnType<typeof useRicoRewards>;

export type RewardsViewProps = Pick<
  RewardsState,
  | "address"
  | "isConnected"
  | "isHubChain"
  | "pendingAction"
  | "cashbackPercent"
  | "globalStats"
  | "breakdown"
  | "hasUnsyncedVolume"
  | "canClaim"
  | "isPoolUnderfunded"
  | "poolShortfallRico"
  | "hasBackfillRoot"
  | "hasClaimedBackfill"
> & {
  onSync: () => void;
  onClaim: () => void;
  /** Present when this wallet has an entry in the published repair list. */
  backfill?: { volumeUSD: string; onClaim: () => void } | null;
};

// --- number formatting (the hook hands amounts over as decimal strings) ---

const num = (v: string) => {
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : 0;
};

const fmt = (n: number, digits = 2) =>
  n.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });

/** Compact above 100k, whole above 1k, cents below. */
const compact = (n: number) => {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 100_000) return `${(n / 1_000).toFixed(1)}K`;
  return fmt(n, n >= 1_000 ? 0 : 2);
};

const usd = (v: string | number, digits?: number) => {
  const n = typeof v === "number" ? v : num(v);
  return `$${fmt(n, digits ?? (n >= 1_000 || Number.isInteger(n) ? 0 : 2))}`;
};

/**
 * The rewards page in the position-card design. Presentational, so it can be
 * driven by the live engine or by fixtures (app/dev/rewards-preview).
 */
export const RewardsView = (props: RewardsViewProps) => {
  const { isConnected, isHubChain, globalStats, breakdown, cashbackPercent } = props;

  return (
    <div className="mx-auto w-full max-w-3xl space-y-5">
      <PanelPageHeading kicker="Rico Rewards" title="Cashback">
        {cashbackPercent || 20}% of your volume back in RICO. Your volume is read straight from the Hub — nothing
        needs to be recorded for you.
      </PanelPageHeading>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <PanelTile label="Your volume" value={usd(breakdown.totalVolumeUSD)} sub="read from the Hub" />
        <PanelTile label="Owed to you" value={compact(num(breakdown.pendingRico))} tone="gold" sub="RICO" />
        <PanelTile label="Claimable now" value={compact(num(breakdown.claimableNowRico))} tone="green" sub="RICO" />
      </div>

      {!globalStats.active && <PanelNotice tone="gold">The campaign is paused. Syncing reopens when it resumes.</PanelNotice>}
      {props.isPoolUnderfunded && (
        <PanelNotice tone="gold">
          <b className="font-mono">The pool is short by {compact(num(props.poolShortfallRico))} RICO.</b> Your rewards
          are still recorded on-chain and stay claimable — claims pay out as the pool is topped up.
        </PanelNotice>
      )}
      {isConnected && !isHubChain && (
        <PanelNotice tone="red">Switch your wallet to BNB Smart Chain to sync and claim.</PanelNotice>
      )}

      {isConnected ? (
        <CashbackCard {...props} />
      ) : (
        <PanelEmpty title="Connect your wallet" body="Your cashback is calculated from your on-chain Hub activity." />
      )}
    </div>
  );
};

// ===================================================================
//                         MY CASHBACK
// ===================================================================

const CashbackCard = ({
  isHubChain,
  pendingAction,
  cashbackPercent,
  globalStats,
  breakdown,
  hasUnsyncedVolume,
  canClaim,
  backfill,
  onSync,
  onClaim,
}: RewardsViewProps) => {
  const [detailsOpen, setDetailsOpen] = useState(false);

  const total = num(breakdown.totalVolumeUSD);
  const credited = num(breakdown.creditedVolumeUSD);
  const unsynced = num(breakdown.unsyncedUSD);
  const busy = pendingAction !== null;

  const rate = cashbackPercent || 20;

  return (
    <PanelCard>
      {/* A rewards statement, not a position card: what you earned, then the
          activity it came from, in plain reading order. */}
      <div className="px-4 pt-5 pb-4 sm:px-5">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="!font-mono text-[15px] font-bold tracking-tight text-white">Your cashback</h2>
          <span
            className={cx(
              "!font-mono text-[11px] font-medium",
              globalStats.active ? "text-[#4fd1a1]" : "text-[#e8b64c]",
            )}
          >
            {globalStats.active ? "Campaign live" : "Campaign paused"}
          </span>
        </div>

        <div className="mt-4 flex flex-wrap items-baseline gap-x-2 gap-y-1">
          <span className="!font-mono text-[34px] font-bold leading-none tabular-nums text-[#4fd1a1]">
            {compact(num(breakdown.pendingRico))}
          </span>
          <span className="!font-mono text-[13px] font-bold text-[#4fd1a1]/80">RICO</span>
          <span className="text-[13px] text-[#8b8f98]">earned and owed to you</span>
        </div>

        <p className="mt-2 text-[12.5px] leading-relaxed text-[#8b8f98]">
          {rate}% of the <span className="font-mono text-white/85">{usd(total)}</span> of activity RicoMatrix has
          recorded for your wallet. Nothing needs to be submitted on your behalf — it is read from the Hub directly.
        </p>
      </div>

      <PanelBand>
        <MicroLabel className="mb-3">Where this came from</MicroLabel>
        <PanelRow label="Chapter purchases" value={usd(breakdown.personalSpendUSD)} />
        <PanelRow label="Matrix earnings" value={usd(breakdown.matrixEarnedUSD)} />
        {num(breakdown.backfilledUSD) > 0 && (
          <PanelRow label="Recovered from the old contract" value={usd(breakdown.backfilledUSD)} />
        )}
        <PanelRow
          label="Not yet settled"
          value={
            <span className={hasUnsyncedVolume ? "text-[#e8b64c]" : undefined}>{usd(unsynced)}</span>
          }
        />
      </PanelBand>

      {backfill && (
        <PanelBand>
          <PanelNotice tone="green">
            <span className="flex flex-wrap items-center justify-between gap-3">
              <span>
                <b className="font-mono">{usd(backfill.volumeUSD)}</b> of your volume was never recorded while the
                old reward contract was down. Recover it to earn cashback on it.
              </span>
              <button
                type="button"
                onClick={backfill.onClaim}
                disabled={busy}
                className="rounded-lg bg-[#4fd1a1] px-3 py-1.5 !font-mono text-[12px] font-bold text-[#06231a] disabled:opacity-50"
              >
                {pendingAction === "reward-backfill" ? "…" : "Recover"}
              </button>
            </span>
          </PanelNotice>
        </PanelBand>
      )}

      <PanelBand>
        <MicroLabel className="mb-3">Payout</MicroLabel>
        <PanelRow label="Earned and owed" value={`${compact(num(breakdown.pendingRico))} RICO`} />
        <PanelRow
          label="Ready to claim now"
          value={
            <span className={num(breakdown.claimableNowRico) > 0 ? "text-[#4fd1a1]" : undefined}>
              {compact(num(breakdown.claimableNowRico))} RICO
            </span>
          }
        />
        <PanelRow label="Already claimed" value={`${compact(num(breakdown.claimedRico))} RICO`} />
      </PanelBand>

      <PanelDetails title="Reward details" open={detailsOpen} onToggle={() => setDetailsOpen((v) => !v)}>
        <PanelRow label="Volume already rewarded" value={usd(credited)} />
        <PanelRow label="Volume waiting to settle" value={usd(unsynced)} />
        <PanelRow label="Reward pool" value={`${compact(num(globalStats.poolBalanceRico))} RICO`} />
        <PanelRow label="Owed to everyone" value={`${compact(num(globalStats.outstandingDebtRico))} RICO`} />
        <PanelRow label="Claimed by everyone" value={`${compact(num(globalStats.totalClaimedRico))} RICO`} />
        <p className="pt-1 text-[11.5px] leading-relaxed text-[#8b8f98]">
          Sync settles any new volume into RICO. Your reward is recorded even if the pool is empty, and pays out as
          the pool is topped up.
        </p>
      </PanelDetails>

      <SplitActions
        left={{
          label: "Sync",
          onClick: onSync,
          disabled: !isHubChain || !globalStats.active || !hasUnsyncedVolume || busy,
          busy: pendingAction === "reward-sync",
          hint: hasUnsyncedVolume ? `${usd(unsynced)} to settle` : "up to date",
        }}
        right={{
          label: "Claim",
          onClick: onClaim,
          disabled: !isHubChain || !canClaim || busy,
          busy: pendingAction === "reward-claim",
          hint: canClaim ? `${compact(num(breakdown.claimableNowRico))} RICO` : "nothing to claim",
        }}
      />
    </PanelCard>
  );
};
