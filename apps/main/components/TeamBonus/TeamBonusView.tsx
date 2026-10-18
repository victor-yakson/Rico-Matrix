"use client";

import { useState } from "react";
import {
  MicroLabel,
  PanelBand,
  PanelCard,
  PanelChip,
  PanelEmpty,
  PanelNotice,
  PanelPageHeading,
  PanelRow,
  PanelTile,
  PrimaryAction,
  cx,
  type PanelChipTone,
} from "@rico-matrix/ui";

import type { RewardChoice, TeamBonusState, TeamRank } from "../../hooks/useTeamBonus";

const num = (v: string) => {
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : 0;
};
const fmt = (n: number, digits = 0) =>
  n.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
const usd = (v: string | number) => `$${fmt(typeof v === "number" ? v : num(v), num(String(v)) < 1000 ? 2 : 0)}`;
const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;

const STATUS: Record<TeamRank["status"], { label: string; tone: PanelChipTone }> = {
  NONE: { label: "Not applied", tone: "muted" },
  PENDING: { label: "Under review", tone: "gold" },
  SETTLED: { label: "Approved", tone: "green" },
  REJECTED: { label: "Rejected", tone: "red" },
};

const rankStatus = (r: TeamRank) => {
  if (r.status !== "NONE" && r.status !== "REJECTED") return STATUS[r.status];
  if (!r.active) return { label: "Closed", tone: "muted" as PanelChipTone };
  if (r.eligible) return { label: r.status === "REJECTED" ? "Rejected · reapply" : "Ready to apply", tone: "green" as PanelChipTone };
  return r.status === "REJECTED" ? STATUS.REJECTED : { label: "Locked", tone: "dark" as PanelChipTone };
};

/** Team bonus (career ranks): progress, legs, rank ladder and the apply flow. Presentational. */
export const TeamBonusView = (props: TeamBonusState) => {
  const { isConnected, isHubChain, paused, nextRank, legs, teamSize, totalPointsUSD } = props;

  return (
    <div className="mx-auto w-full max-w-6xl space-y-5">
      <PanelPageHeading kicker="Team Bonus" title="Career ranks">
        Every purchase in your team earns you points (1 USD = 1 point). Reach a rank with points spread across your
        direct legs and apply. Once approved, the team settles your reward with you directly — as cash or a physical
        reward, your choice.
      </PanelPageHeading>

      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        <PanelTile label="Team points" value={usd(totalPointsUSD)} sub="all generations" tone="gold" />
        <PanelTile label="Team size" value={fmt(teamSize)} sub="licenses below you" />
        <PanelTile label="Direct legs" value={fmt(legs.length)} sub="partners you referred" />
        <PanelTile
          label="Next rank"
          value={nextRank ? `Rank ${nextRank.id}` : "—"}
          sub={nextRank ? `${Math.floor(nextRank.progress * 100)}% there` : "all ranks reached"}
          tone="green"
        />
      </div>

      {paused && (
        <PanelNotice tone="gold">
          The team bonus is paused: new team volume is not counted and applications are closed until it resumes.
        </PanelNotice>
      )}
      {isConnected && !isHubChain && (
        <PanelNotice tone="red">Switch your wallet to BNB Smart Chain to apply for a rank.</PanelNotice>
      )}

      {!isConnected ? (
        <PanelEmpty title="Connect your wallet" body="Your team points and rank progress are read from your license on BNB Smart Chain." />
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:items-start">
          <div className="min-w-0 space-y-5">
            {nextRank && <NextRankCard {...props} rank={nextRank} />}
            <LegsCard {...props} />
          </div>
          <RankLadderCard {...props} />
        </div>
      )}
    </div>
  );
};

// ===================================================================
//                        NEXT RANK + APPLY
// ===================================================================

const NextRankCard = ({
  rank,
  legs,
  legCapUSD,
  paused,
  isHubChain,
  pendingAction,
  applyForRank,
}: TeamBonusState & { rank: TeamRank }) => {
  const [choice, setChoice] = useState<RewardChoice>("CASH");
  const busy = pendingAction === `team-bonus-apply-${rank.id}`;
  const canApply = rank.eligible && (rank.status === "NONE" || rank.status === "REJECTED") && !paused && isHubChain;
  const remaining = Math.max(0, num(rank.targetUSD) - num(rank.qualifiedUSD));
  const legsNeeded = legs.length < 3;

  return (
    <PanelCard>
      <div className="px-4 pt-5 pb-4 sm:px-5">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="!font-mono text-[15px] font-bold tracking-tight text-white">Rank {rank.id}</h2>
          <PanelChip tone={rankStatus(rank).tone}>{rankStatus(rank).label}</PanelChip>
        </div>
        <div className="mt-4 flex flex-wrap items-baseline gap-x-2 gap-y-1">
          <span className="!font-mono text-[30px] font-bold leading-none tabular-nums text-[#4fd1a1]">
            {usd(rank.usdtReward)}
          </span>
          <span className="text-[13px] text-[#8b8f98]">USDT</span>
          <span className="!font-mono text-[18px] font-bold text-[#e8b64c]">+ {fmt(num(rank.ricoReward))} RICO</span>
        </div>

        <div className="mt-4">
          <div className="flex items-baseline justify-between text-[12px]">
            <span className="text-[#8b8f98]">
              {usd(Math.min(num(rank.qualifiedUSD), num(rank.targetUSD)))} of {usd(rank.targetUSD)} counted
            </span>
            <span className="!font-mono text-[#e8b64c]">{remaining > 0 ? `${usd(remaining)} to go` : "target reached"}</span>
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.07]">
            <div
              className="h-full rounded-full bg-[#e8b64c] transition-[width] duration-500"
              style={{ width: `${Math.max(2, Math.min(100, rank.progress * 100))}%` }}
            />
          </div>
          <p className="mt-2 text-[12px] leading-relaxed text-[#8b8f98]">
            Each leg counts for at most <span className="font-mono text-white/85">{usd(legCapUSD)}</span> toward this rank
            ({legs.length <= 1 ? "60%" : "40%"} of the target)
            {legsNeeded && " — build at least three legs to reach a full target"}.
          </p>
        </div>
      </div>

      {canApply && (
        <PanelBand>
          <MicroLabel className="mb-2">Choose your reward</MicroLabel>
          <div className="grid grid-cols-2 gap-2">
            {(["CASH", "PHYSICAL"] as const).map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setChoice(c)}
                className={cx(
                  "rounded-xl border px-3 py-2.5 text-left transition",
                  choice === c ? "border-[#e8b64c]/60 bg-[#2b2415]/60" : "border-white/[0.08] hover:border-white/20",
                )}
              >
                <div className="text-[13px] font-semibold text-white">{c === "CASH" ? "Cash payout" : "Physical reward"}</div>
                <div className="mt-0.5 text-[11.5px] text-[#8b8f98]">
                  {c === "CASH" ? "Settled with you by the team" : "Team arranges the item; amount shown is its value"}
                </div>
              </button>
            ))}
          </div>
        </PanelBand>
      )}

      <PrimaryAction
        label={rank.status === "PENDING" ? "Application under review" : canApply ? `Apply for rank ${rank.id}` : "Not eligible yet"}
        onClick={() => void applyForRank(rank.id, choice)}
        disabled={!canApply}
        busy={busy}
        hint={
          rank.status === "PENDING"
            ? "the team will review it and contact you"
            : canApply
              ? choice === "CASH"
                ? "cash payout"
                : "physical reward"
              : remaining > 0
                ? `${usd(remaining)} more balanced volume needed`
                : "add more legs to balance your team"
        }
      />
    </PanelCard>
  );
};

// ===================================================================
//                              LEGS
// ===================================================================

const LegsCard = ({ legs, legCapUSD, nextRank }: TeamBonusState) => (
  <PanelCard>
    <div className="px-4 pt-5 pb-4 sm:px-5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="!font-mono text-[15px] font-bold tracking-tight text-white">Your legs</h2>
        <span className="!font-mono text-[11px] text-[#8b8f98]">{legs.length} direct</span>
      </div>
      <p className="mt-1.5 text-[12.5px] leading-relaxed text-[#8b8f98]">
        Points from each partner you referred, including their whole team. Balanced legs count in full; a strong leg
        is capped{nextRank ? ` at ${usd(legCapUSD)} for rank ${nextRank.id}` : ""}.
      </p>
    </div>
    <PanelBand>
      {legs.length === 0 ? (
        <p className="py-6 text-center text-[13px] text-[#8b8f98]">No team volume yet. Refer partners to start earning points.</p>
      ) : (
        <ul className="space-y-2.5">
          {legs.map((leg) => {
            const capped = nextRank !== null && num(leg.pointsUSD) > num(legCapUSD);
            return (
              <li key={leg.address}>
                <div className="flex items-baseline justify-between text-[12.5px]">
                  <span className="font-mono text-white/90">{short(leg.address)}</span>
                  <span className={cx("font-mono tabular-nums", capped ? "text-[#e8b64c]" : "text-white/85")}>
                    {usd(leg.pointsUSD)}
                    {capped && <span className="ml-1 text-[10.5px] text-[#8b8f98]">(capped)</span>}
                  </span>
                </div>
                <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-white/[0.06]">
                  <div className="h-full rounded-full bg-[#4fd1a1]/80" style={{ width: `${Math.max(2, leg.share * 100)}%` }} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </PanelBand>
  </PanelCard>
);

// ===================================================================
//                           RANK LADDER
// ===================================================================

const RankLadderCard = ({ ranks, teamBonusPoolUSD, generations }: TeamBonusState) => (
  <PanelCard>
    <div className="px-4 pt-5 pb-4 sm:px-5">
      <h2 className="!font-mono text-[15px] font-bold tracking-tight text-white">Rank ladder</h2>
      <p className="mt-1.5 text-[12.5px] leading-relaxed text-[#8b8f98]">
        Each rank is awarded once. Apply when you are eligible; after approval the team settles the reward with you.
      </p>
    </div>
    <PanelBand>
      <ul className="space-y-px">
        {ranks.map((r) => {
          const st = rankStatus(r);
          return (
            <li key={r.id} className="flex items-center justify-between gap-3 border-b border-white/[0.04] py-2.5 last:border-0">
              <div className="min-w-0">
                <div className="text-[12.5px] text-white/90">Rank {r.id}</div>
                <div className="!font-mono text-[11px] text-[#8b8f98]">at {usd(r.targetUSD)} team points</div>
              </div>
              <div className="shrink-0 text-right">
                <div className="!font-mono text-[12.5px] font-bold tabular-nums text-[#4fd1a1]">
                  {usd(r.usdtReward)} <span className="text-[#e8b64c]">+{fmt(num(r.ricoReward))} RICO</span>
                </div>
                <PanelChip tone={st.tone} className="mt-1 !px-1.5 !py-0.5 !text-[10px]">
                  {st.label}
                </PanelChip>
              </div>
            </li>
          );
        })}
      </ul>
    </PanelBand>
    <PanelBand>
      <MicroLabel className="mb-3">Team volume by generation</MicroLabel>
      {generations.filter((g) => g.licenses > 0 || num(g.volumeUSD) > 0).length === 0 ? (
        <p className="text-[12.5px] text-[#8b8f98]">No team activity yet.</p>
      ) : (
        generations
          .filter((g) => g.licenses > 0 || num(g.volumeUSD) > 0)
          .map((g) => (
            <PanelRow key={g.generation} label={`Generation ${g.generation} · ${g.licenses} licenses`} value={usd(g.volumeUSD)} />
          ))
      )}
      <PanelRow label="Team bonus pool" value={usd(teamBonusPoolUSD)} />
    </PanelBand>
  </PanelCard>
);
