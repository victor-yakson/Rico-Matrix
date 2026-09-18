"use client";

import { useEffect, useMemo, useState } from "react";
import {
  CrownIcon,
  MicroLabel,
  PanelBand,
  PanelCard,
  PanelDetails,
  PanelEmpty,
  PanelNotice,
  PanelPageHeading,
  PanelRow,
  PanelTabs,
  PanelTile,
  SplitActions,
  TrophyIcon,
  cx,
  type PanelTrackTone,
} from "@rico-matrix/ui";

import type { useRicoRewards, ThroneRecord } from "../../hooks/useRicoRewards";

type RewardsState = ReturnType<typeof useRicoRewards>;

export type RewardsViewProps = Pick<
  RewardsState,
  | "address"
  | "isConnected"
  | "isHubChain"
  | "pendingAction"
  | "cashbackPercent"
  | "firstMilestoneUSD"
  | "milestoneStepUSD"
  | "throneRewardRico"
  | "globalStats"
  | "breakdown"
  | "hasUnsyncedVolume"
  | "canClaim"
  | "isPoolUnderfunded"
  | "poolShortfallRico"
  | "hasBackfillRoot"
  | "hasClaimedBackfill"
  | "fetchThroneRecords"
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

/** "$1.2M", "$413K" — for tiles too narrow for a full dollar figure. */
const usdCompact = (v: string) => {
  const n = num(v);
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 10_000) return `$${Math.round(n / 1_000)}K`;
  return usd(n);
};

const short = (a?: string) => (a ? `${a.slice(0, 6)}…${a.slice(-4)}` : "");

type Tab = "mine" | "thrones";

/**
 * The rewards page in the position-card design. Presentational, so it can be
 * driven by the live engine or by fixtures (app/dev/rewards-preview).
 */
export const RewardsView = (props: RewardsViewProps) => {
  const { isConnected, isHubChain, globalStats, breakdown, cashbackPercent } = props;
  const [tab, setTab] = useState<Tab>("mine");

  return (
    <div className="mx-auto w-full max-w-7xl space-y-5">
      <PanelPageHeading kicker="Rico Rewards" title="Cashback & Game of Thrones">
        {cashbackPercent || 20}% of your volume back in RICO, plus a throne bonus at every milestone. Your volume is
        read straight from the Hub — nothing needs to be recorded for you.
      </PanelPageHeading>

      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        <PanelTile label="Your volume" value={usd(breakdown.totalVolumeUSD)} sub="read from the Hub" />
        <PanelTile label="Owed to you" value={compact(num(breakdown.pendingRico))} tone="gold" sub="RICO" />
        <PanelTile label="Claimable now" value={compact(num(breakdown.claimableNowRico))} tone="green" sub="RICO" />
        <PanelTile
          label="Thrones"
          value={String(breakdown.thronesWon)}
          sub={`${globalStats.throneCount} won by everyone`}
        />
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

      <div className="lg:hidden">
        <PanelTabs<Tab>
          value={tab}
          onChange={setTab}
          tabs={[
            { id: "mine", label: "Mine", icon: <CrownIcon />, count: breakdown.thronesWon },
            { id: "thrones", label: "Board", icon: <TrophyIcon />, count: globalStats.throneCount },
          ]}
        />
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:items-start">
        <div className={cx("min-w-0", tab !== "mine" && "hidden lg:block")}>
          {isConnected ? (
            <CashbackCard {...props} />
          ) : (
            <PanelEmpty title="Connect your wallet" body="Your cashback is calculated from your on-chain Hub activity." />
          )}
        </div>
        <div className={cx("min-w-0", tab !== "thrones" && "hidden lg:block")}>
          <ThroneRoomCard {...props} />
        </div>
      </div>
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
  firstMilestoneUSD,
  milestoneStepUSD,
  throneRewardRico,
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
  const first = num(firstMilestoneUSD);
  const step = num(milestoneStepUSD);
  const throneBonus = num(throneRewardRico);
  const busy = pendingAction !== null;

  // --- Game of Thrones track: a five-throne window around where you are ---
  const throne = useMemo(() => {
    if (first <= 0) return null;
    const at = (n: number) => (n <= 0 ? 0 : first + (n - 1) * Math.max(step, 0));
    const reachedBy = (v: number) => (v < first ? 0 : step > 0 ? 1 + Math.floor((v - first) / step) : 1);

    const crossed = reachedBy(total);
    const won = breakdown.thronesWon;
    const from = Math.max(1, crossed - 1);
    const nums = Array.from({ length: step > 0 ? 5 : 1 }, (_, i) => from + i);
    const lo = at(from - 1);
    const hi = at(nums[nums.length - 1]);
    const pos = (v: number) => (hi > lo ? (v - lo) / (hi - lo) : 1);

    const next = crossed + 1;
    const prevAt = at(crossed);
    const nextAt = at(next);
    const toNext = Math.max(0, nextAt - total);
    const share = nextAt > prevAt ? (total - prevAt) / (nextAt - prevAt) : 1;

    return {
      nums,
      lo,
      at,
      pos,
      won,
      crossed,
      next,
      nextAt,
      toNext,
      share: Math.min(1, Math.max(0, share)),
      progress: Math.min(1, Math.max(0, pos(total))),
      statusOf: (n: number): { label: string; tone: PanelTrackTone } =>
        n <= won
          ? { label: "WON", tone: "done" }
          : n <= crossed
            ? { label: "SYNC", tone: "ready" }
            : n === crossed + 1
              ? { label: "NEXT", tone: "active" }
              : { label: "PENDING", tone: "pending" },
    };
  }, [first, step, total, breakdown.thronesWon]);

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

      {throne && (
        <PanelBand>
          <div className="flex items-center gap-2">
            <CrownIcon className="!h-4 !w-4 text-[#e8b64c]" />
            <h3 className="!font-mono text-[13px] font-bold text-white">Game of Thrones</h3>
          </div>
          <p className="mt-1.5 text-[12.5px] leading-relaxed text-[#8b8f98]">
            Every {usd(step, 0)} of activity earns you a throne worth{" "}
            <span className="font-mono text-[#e8b64c]">{fmt(throneBonus, 0)} RICO</span>, on top of your cashback.
            You have won <span className="font-mono text-white/85">{breakdown.thronesWon}</span> so far.
          </p>

          {/* One bar toward the next throne, rather than a milestone track. */}
          <div className="mt-4">
            <div className="flex items-baseline justify-between text-[12px]">
              <span className="text-[#8b8f98]">Next throne at {usd(throne.nextAt, 0)}</span>
              <span className="!font-mono text-[#e8b64c]">{usd(throne.toNext, 0)} to go</span>
            </div>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.07]">
              <div
                className="h-full rounded-full bg-[#e8b64c] transition-[width] duration-500"
                style={{ width: `${Math.max(2, Math.min(100, throne.share * 100))}%` }}
              />
            </div>
          </div>

          <ul className="mt-4 space-y-px">
            {throne.nums.map((n) => {
              const st = throne.statusOf(n);
              const won = st.tone === "done";
              const ready = st.tone === "ready";
              return (
                <li
                  key={n}
                  className="flex items-center justify-between gap-3 border-b border-white/[0.04] py-2.5 last:border-0"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <CrownIcon
                      className={cx(
                        "!h-3.5 !w-3.5 shrink-0",
                        won ? "text-[#4fd1a1]" : ready ? "text-[#e8b64c]" : "text-white/20",
                      )}
                    />
                    <div className="min-w-0">
                      <div className="truncate text-[12.5px] text-white/90">Throne {n}</div>
                      <div className="!font-mono text-[11px] whitespace-nowrap text-[#8b8f98]">
                        at {usd(throne.at(n), 0)}
                      </div>
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div
                      className={cx(
                        "!font-mono text-[12.5px] font-bold tabular-nums",
                        won ? "text-[#4fd1a1]" : ready ? "text-[#e8b64c]" : "text-white/35",
                      )}
                    >
                      +{compact(throneBonus)}
                    </div>
                    <div className="!font-mono text-[10.5px] text-[#8b8f98]">
                      {won ? "Won" : ready ? "Reached — sync it" : "Locked"}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </PanelBand>
      )}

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
        <PanelRow label="First throne" value={usd(first, 0)} />
        <PanelRow label="Then every" value={usd(step, 0)} />
        <PanelRow label="Throne bonus" value={`${fmt(throneBonus, 0)} RICO`} />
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

// ===================================================================
//                          THRONE ROOM
// ===================================================================

const PAGE_SIZE = 10;

const ThroneRoomCard = ({ address, globalStats, throneRewardRico, fetchThroneRecords }: RewardsViewProps) => {
  const [records, setRecords] = useState<ThroneRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [status, setStatus] = useState<"loading" | "idle">("loading");

  useEffect(() => {
    let cancelled = false;
    fetchThroneRecords(0, PAGE_SIZE).then(({ records: first, total: count }) => {
      if (cancelled) return;
      setRecords(first);
      setTotal(count);
      setStatus("idle");
    });
    return () => {
      cancelled = true;
    };
  }, [fetchThroneRecords]);

  const loadMore = async () => {
    setStatus("loading");
    const { records: more } = await fetchThroneRecords(records.length, PAGE_SIZE);
    setRecords((prev) => [...prev, ...more]);
    setStatus("idle");
  };

  const refresh = async () => {
    setStatus("loading");
    const { records: first, total: count } = await fetchThroneRecords(0, PAGE_SIZE);
    setRecords(first);
    setTotal(count);
    setStatus("idle");
  };

  const mine = address?.toLowerCase();

  return (
    <PanelCard>
      <div className="px-4 pt-5 pb-4 sm:px-5">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="!font-mono text-[15px] font-bold tracking-tight text-white">Thrones won</h2>
          <span className="!font-mono text-[11px] text-[#8b8f98]">
            {total || globalStats.throneCount} across everyone
          </span>
        </div>
        <p className="mt-1.5 text-[12.5px] leading-relaxed text-[#8b8f98]">
          Every milestone anyone has crossed, each paying{" "}
          <span className="font-mono text-[#e8b64c]">{compact(num(throneRewardRico))} RICO</span>.
        </p>
      </div>

      <PanelBand>
        <MicroLabel className="mb-3">Reward pool</MicroLabel>
        <PanelRow label="Available to pay out" value={`${compact(num(globalStats.poolBalanceRico))} RICO`} />
        <PanelRow label="Claimed so far" value={`${compact(num(globalStats.totalClaimedRico))} RICO`} />
        <PanelRow label="Activity rewarded" value={usdCompact(globalStats.volumeCreditedUSD)} />
      </PanelBand>

      <PanelBand>
        <div className="mb-3 flex items-baseline justify-between">
          <MicroLabel>Recent thrones</MicroLabel>
          <span className="!font-mono text-[11px] text-[#8b8f98]">
            {records.length}/{total}
          </span>
        </div>
        {records.length === 0 ? (
          <p className="py-8 text-center text-[13px] text-[#8b8f98]">
            {status === "loading" ? "Loading…" : "No thrones claimed yet."}
          </p>
        ) : (
          <div className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#0b0c0f]">
            {records.map((r, i) => {
              const isMe = r.winner.toLowerCase() === mine;
              return (
                <div
                  key={`${r.winner}-${r.timestamp}-${i}`}
                  className={cx(
                    "grid grid-cols-[auto_1fr_auto] items-center gap-3 border-b border-white/[0.05] px-3 py-2.5 last:border-0",
                    isMe && "bg-[#2b2415]/50",
                  )}
                >
                  <span className="w-6 text-right font-mono text-[11px] text-[#6f747c]">{i + 1}</span>
                  <div className="min-w-0">
                    <div className={cx("truncate font-mono text-[12.5px] font-bold", isMe ? "text-[#e8b64c]" : "text-white")}>
                      {isMe ? "You" : short(r.winner)}
                    </div>
                    <div className="truncate font-mono text-[10.5px] text-[#8b8f98]">
                      {usd(r.milestoneUSD, 0)} ·{" "}
                      {new Date(r.timestamp * 1000).toLocaleDateString("en-GB", { day: "2-digit", month: "short" })}
                    </div>
                  </div>
                  <span className="font-mono text-[13px] font-bold tabular-nums text-[#4fd1a1]">
                    +{compact(num(r.rewardRico))}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </PanelBand>

      <SplitActions
        left={{
          label: "Load more",
          onClick: () => void loadMore(),
          disabled: records.length >= total,
          busy: status === "loading" && records.length > 0,
          hint: records.length >= total ? "all loaded" : `${total - records.length} more`,
        }}
        right={{
          label: "Refresh",
          onClick: () => void refresh(),
          disabled: status === "loading",
          hint: `${records.filter((r) => r.winner.toLowerCase() === mine).length} yours shown`,
        }}
      />
    </PanelCard>
  );
};
