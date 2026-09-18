"use client";

import { useState } from "react";

import { LockTrack } from "./LockTrack";
import {
  ActionBar,
  Band,
  Card,
  ChevronDown,
  Chip,
  CoinsIcon,
  InfoIcon,
  MicroLabel,
  Tile,
  TokenBadge,
  cx,
} from "./primitives";
import {
  DEFAULT_CLAIM_INTERVAL,
  bonusAtUnlock,
  buildMilestones,
  canClaim,
  claimableNow,
  dailyReward,
  elapsedShare,
  formatApy,
  formatDateTime,
  formatRicoAmount,
  formatMonth,
  formatRicoCompact,
  formatRicoTight,
  formatSpan,
  isUnlocked,
  nextClaimAt,
  planLabel,
  planName,
  positionTag,
  rewardFor,
  stillToEarn,
  unlocksAt,
  type Milestone,
  type StakePosition,
} from "./stakingMath";
import type { StakingPlan } from "./useStakingV2";

const STATUS_COPY: Record<Milestone["status"], { label: string; tone: string }> = {
  settled: { label: "SETTLED", tone: "text-[#4fd1a1]" },
  earned: { label: "CLAIMABLE", tone: "text-[#e8b64c]" },
  accruing: { label: "ACCRUING", tone: "text-white/80" },
  upcoming: { label: "PENDING", tone: "text-white/70" },
};

export type PositionCardProps = {
  position: StakePosition;
  now: number;
  claimInterval?: number;
  plans: StakingPlan[];
  pendingAction: string | null;
  onClaim: (index: number) => void;
  onUnstake: (index: number) => void;
  onRestake: (index: number, duration: number) => void;
  explorerUrl?: string;
};

/**
 * One staking position, laid out like the reference trading card:
 * header → headline figures → tiles → lock track → milestone targets →
 * rule chips → payout summary → details → split actions.
 */
export const PositionCard = ({
  position: p,
  now,
  claimInterval = DEFAULT_CLAIM_INTERVAL,
  plans,
  pendingAction,
  onClaim,
  onUnstake,
  onRestake,
  explorerUrl,
}: PositionCardProps) => {
  const [open, setOpen] = useState(false);

  const unlocked = isUnlocked(p, now);
  const claimable = claimableNow(p, now);
  const toEarn = stillToEarn(p, now);
  const bonus = bonusAtUnlock(p);
  const atUnlock = p.amount + claimable + toEarn + bonus;
  const nextClaim = nextClaimAt(p, claimInterval);
  const claimReady = canClaim(p, now, claimInterval);
  const elapsed = elapsedShare(p, now);
  const milestones = buildMilestones(p, now);
  const reached = milestones.filter((m) => m.end <= now).length;
  const earnedPct = p.amount > BigInt(0) ? Number((claimable * BigInt(1_000_000)) / p.amount) / 10_000 : 0;
  const tenure = Math.min(p.duration, Math.max(0, now - p.startTime));
  const unit = milestones.length > 1 && milestones[0].label.startsWith("Y") ? "YEAR" : "STAGE";

  const termReward = rewardFor(p.amount, p.apyBps, p.duration);

  const busy = (key: string) => pendingAction === `${key}-${p.index}`;

  return (
    <Card>
      {/* ---------------- header ---------------- */}
      <div className="px-4 pb-4 pt-4 sm:px-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <TokenBadge />
              <h3 className="truncate !font-mono text-[19px] font-black tracking-tight text-white">
                RICO<span className="text-[#e8b64c]">·</span>{planLabel(p.duration)}
              </h3>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <span className="font-mono text-[11.5px] font-semibold uppercase tracking-wide text-[#9aa0a9]">
                RICO STAKE · {unlocked ? "UNLOCKED" : "LOCKED"}
              </span>
              <span className="rounded bg-[#17191e] px-1.5 py-0.5 font-mono text-[10.5px] font-bold text-white/85">
                {positionTag(p.index)}
              </span>
            </div>
            <div className="mt-1.5 font-mono text-[12px] font-semibold text-[#e8b64c]">
              {planName(p.duration)}
              {p.legacyTerms && " · Migrated"}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <Chip tone="green">{formatApy(p.apyBps)}</Chip>
            <Chip tone="dark">{planLabel(p.duration)}</Chip>
          </div>
        </div>
      </div>

      {/* ---------------- headline figures ---------------- */}
      <Band>
        <div className="grid grid-cols-[1fr_1fr_1.25fr] gap-3">
          <div className="min-w-0">
            <MicroLabel>Staked</MicroLabel>
            <div className="mt-1 truncate font-mono text-[14px] font-bold tabular-nums text-white">
              {formatRicoAmount(p.amount, 0)}
            </div>
          </div>
          <div className="min-w-0">
            <MicroLabel>Daily</MicroLabel>
            <div className="mt-1 truncate font-mono text-[14px] font-bold tabular-nums text-white">
              {formatRicoAmount(dailyReward(p))}
            </div>
          </div>
          <div className="min-w-0 text-right">
            <MicroLabel>Earned</MicroLabel>
            <div className="mt-1 truncate font-mono text-[16px] font-bold tabular-nums text-[#4fd1a1]">
              +{formatRicoTight(claimable)}
            </div>
            <div className="font-mono text-[11px] font-semibold text-[#4fd1a1]/80">
              +{earnedPct.toFixed(2)}%
            </div>
          </div>
        </div>
      </Band>

      {/* ---------------- tiles ---------------- */}
      <Band className="!pt-0 border-t-0">
        <div className="grid grid-cols-2 gap-2 @lg:grid-cols-4">
          {/* A migrated position only accrues here from the day it arrived, so
              its full-term figure would overstate what this contract pays. */}
          <Tile
            label={p.legacyTerms ? "Payable here" : "Term reward"}
            value={formatRicoCompact(p.legacyTerms ? claimable + toEarn + bonus : termReward)}
            tone="green"
          />
          <Tile label="APY" value={formatApy(p.apyBps)} />
          <Tile
            label="Next claim"
            value={unlocked ? "At exit" : claimReady ? "Now" : formatSpan(nextClaim - now)}
            tone={claimReady ? "green" : "default"}
          />
          <Tile
            label="Unlock"
            value={unlocked ? "Open" : formatSpan(unlocksAt(p) - now)}
            tone={unlocked ? "gold" : "red"}
          />
        </div>
      </Band>

      {/* ---------------- lock track ---------------- */}
      <Band>
        <div className="mb-3 flex items-center justify-between">
          <span
            className={cx(
              "font-mono text-[12.5px] font-bold uppercase tracking-wide",
              unlocked ? "text-[#e8b64c]" : "text-[#4fd1a1]",
            )}
          >
            {unlocked ? "Unlocked" : "Lock active"}
          </span>
          <span className="font-mono text-[12.5px] font-bold uppercase tracking-wide text-white/90">
            {unlocked ? "Ready to exit" : "No early exit"}
          </span>
        </div>

        <LockTrack milestones={milestones} elapsed={elapsed} unlocked={unlocked} />

        <div className="mt-3 flex items-center justify-between font-mono text-[12.5px] text-[#9aa0a9]">
          <span>
            {unit} {Math.min(reached + (unlocked ? 0 : 1), milestones.length)}/{milestones.length}
          </span>
          <span>{Math.floor(elapsed * 100)}% served</span>
        </div>

        {/* milestone targets — the reference's TP1…TP5 */}
        <div className="mt-4 grid grid-cols-2 gap-2">
          {milestones.map((m, i) => {
            const status =
              unlocked && m.status === "earned" ? { label: "AT EXIT", tone: "text-[#e8b64c]" } : STATUS_COPY[m.status];
            return (
              <div key={m.label + i} className="rounded-xl border border-white/[0.08] bg-[#0b0c0f] px-3 py-3">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[13px] font-bold text-white">{m.label}</span>
                  <span className={cx("font-mono text-[11px] font-bold", status.tone)}>{status.label}</span>
                </div>
                <div
                  className={cx(
                    "mt-2 text-right font-mono text-[14px] font-bold tabular-nums",
                    m.status === "settled" ? "text-white/35" : "text-[#4fd1a1]",
                  )}
                >
                  +{formatRicoTight(m.reward)}
                </div>
                <div className="mt-1 truncate text-[11px] text-[#8b8f98]">
                  {m.status === "settled" && `Settled · ${formatMonth(m.end)}`}
                  {m.status === "earned" && (unlocked ? "Paid on unstake" : `Ready · ${formatMonth(m.end)}`)}
                  {m.status === "accruing" && `${Math.floor(m.progress * 100)}% · to ${formatMonth(m.end)}`}
                  {m.status === "upcoming" && `From ${formatMonth(m.start)}`}
                </div>
              </div>
            );
          })}
        </div>

        {/* rule chips */}
        <div className="mt-4 flex flex-wrap gap-1.5">
          <Chip tone="green" className="!text-[10.5px]">
            Claim / {Math.round(claimInterval / 86_400)}D
          </Chip>
          <Chip tone="muted" className="!text-[10.5px]">
            Early exit off
          </Chip>
          <Chip tone={p.legacyTerms ? "gold" : "green"} className="!text-[10.5px]">
            {p.legacyTerms ? "Legacy rate" : "Current rate"}
          </Chip>
          {p.bonusBps > 0 && (
            <Chip tone="gold" className="!text-[10.5px]">
              Bonus {formatApy(p.bonusBps)}
            </Chip>
          )}
        </div>
      </Band>

      {/* ---------------- payout summary ---------------- */}
      <Band>
        <div className="mb-3 flex items-center gap-2">
          <CoinsIcon className="text-[#e8b64c]" />
          <span className="font-mono text-[12.5px] font-bold uppercase tracking-wide text-white/90">
            Reward progress
          </span>
          <span className="rounded bg-[#2b2415] px-1.5 py-0.5 font-mono text-[10.5px] font-bold text-[#e8b64c]">
            {Math.floor(elapsed * 100)}%
          </span>
          <span
            className="text-[#8b8f98]"
            title="Reward accrues every second. Claim it every 30 days; whatever is left is paid out with your principal when the lock ends."
          >
            <InfoIcon />
          </span>
        </div>
        <div className="grid grid-cols-3 gap-2">
          <Tile label="Earned" value={formatRicoCompact(claimable)} tone="green" />
          <Tile label="To earn" value={formatRicoCompact(toEarn)} />
          <Tile label="At unlock" value={formatRicoCompact(atUnlock)} tone="gold" />
        </div>
      </Band>

      {/* ---------------- details ---------------- */}
      <div className="border-t border-white/[0.06]">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="flex w-full items-center justify-between px-4 py-4 text-left sm:px-5"
          aria-expanded={open}
        >
          <span className="text-[15px] font-semibold text-white/95">Position details</span>
          <ChevronDown className={cx("text-white/70 transition-transform", open && "rotate-180")} />
        </button>

        {open && (
          <div className="space-y-2 px-4 pb-4 sm:px-5">
            <DetailRow label="Plan" value={`${planName(p.duration)} · ${formatApy(p.apyBps)} APY`} />
            <DetailRow label="Rate book" value={p.legacyTerms ? "Legacy (migrated position)" : "Current"} />
            <DetailRow label="Locked on" value={formatDateTime(p.startTime)} />
            <DetailRow label="Unlocks" value={formatDateTime(unlocksAt(p))} />
            <DetailRow label="Time served" value={`${formatSpan(tenure)} of ${formatSpan(p.duration)}`} />
            <DetailRow label="Rewards settled to" value={formatDateTime(p.accruedUntil)} />
            <DetailRow label="Last claim" value={formatDateTime(p.lastClaimAt)} />
            {!unlocked && <DetailRow label="Next claim" value={formatDateTime(nextClaim)} />}
            {p.bonusBps > 0 && (
              <DetailRow label="Size bonus at unlock" value={`${formatRicoAmount(bonus)} RICO`} />
            )}
            {explorerUrl && (
              <a
                href={explorerUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-block pt-1 font-mono text-[11.5px] text-[#e8b64c] hover:underline"
              >
                View contract ↗
              </a>
            )}

            {unlocked && plans.length > 0 && (
              <div className="pt-3">
                <MicroLabel className="mb-2">Roll over into a new plan</MicroLabel>
                <div className="flex flex-wrap gap-2">
                  {plans.map((plan) => (
                    <button
                      key={plan.duration}
                      type="button"
                      disabled={pendingAction !== null}
                      onClick={() => onRestake(p.index, plan.duration)}
                      className="rounded-lg border border-white/10 bg-[#131519] px-3 py-2 !font-mono text-[12px] font-bold text-white/90 transition hover:border-[#e8b64c]/50 disabled:opacity-50"
                    >
                      {busy("restake") ? "…" : `${planLabel(plan.duration)} · ${formatApy(plan.apyBps)}`}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ---------------- actions ---------------- */}
      <ActionBar
        left={{
          label: "Claim",
          onClick: () => onClaim(p.index),
          disabled: unlocked || !claimReady || pendingAction !== null,
          busy: busy("claim"),
          hint: unlocked
            ? "Paid on unstake"
            : claimReady
              ? `${formatRicoAmount(claimable)} RICO`
              : `in ${formatSpan(nextClaim - now)}`,
        }}
        right={{
          label: "Unstake",
          onClick: () => onUnstake(p.index),
          disabled: !unlocked || pendingAction !== null,
          busy: busy("unstake"),
          hint: unlocked ? `${formatRicoAmount(atUnlock)} RICO` : `locked · ${formatSpan(unlocksAt(p) - now)}`,
        }}
      />
    </Card>
  );
};

const DetailRow = ({ label, value }: { label: string; value: string }) => (
  <div className="flex items-start justify-between gap-4 border-b border-white/[0.04] pb-2 text-[12.5px] last:border-0">
    <span className="text-[#8b8f98]">{label}</span>
    <span className="text-right font-mono text-white/90">{value}</span>
  </div>
);
