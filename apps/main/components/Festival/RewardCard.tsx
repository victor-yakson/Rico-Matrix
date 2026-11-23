"use client";

import {
  batchReleaseAt,
  endsAtFor,
  type FestivalConfig,
  type FestivalMe,
  type MyReward,
  type RewardDef,
  type RewardLive,
} from "../../lib/festival";
import { daysLeft, dateOf, fmt } from "./format";

type Props = {
  reward: RewardDef;
  live?: RewardLive;
  config: FestivalConfig;
  me: FestivalMe | null;
  mine?: MyReward;
  /** The viewed wallet is the connected one, so claim buttons work. */
  canAct: boolean;
  contractLive: boolean;
  busy: string | null;
  now: number;
  onClaim: (reward: RewardDef) => void;
  onRecord: () => void;
};

function Bar({ value, max, tone = "yellow" }: { value: number; max: number; tone?: "yellow" | "emerald" }) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  return (
    <div className="h-2 overflow-hidden rounded-full bg-slate-800" role="progressbar" aria-valuemin={0} aria-valuemax={max} aria-valuenow={Math.min(value, max)}>
      <div className={`h-full rounded-full ${tone === "emerald" ? "bg-emerald-400" : "bg-yellow-400"}`} style={{ width: `${pct}%` }} />
    </div>
  );
}

const CHIP = "inline-flex items-center rounded-full border px-2.5 py-1 text-[0.7rem] font-semibold";

/** What the viewed wallet can do about this incentive right now. */
function MyStatus({ reward, live, me, mine, canAct, contractLive, busy, onClaim, onRecord, config }: Omit<Props, "now">) {
  if (!me) return null;
  const referrals = me.live;
  const target = reward.target;
  const reachedLive = referrals >= target;
  const claimBusy = busy === `claim-${reward.key}`;

  if (!reachedLive) {
    return (
      <div className="mt-4 rounded-xl border border-slate-800 bg-slate-950/50 p-3">
        <div className="mb-2 flex items-baseline justify-between text-xs">
          <span className="text-slate-400">Your qualified referrals</span>
          <span className="font-semibold text-slate-100">{fmt(referrals)} / {fmt(target)}</span>
        </div>
        <Bar value={referrals} max={target} />
        <p className="mt-2 text-xs text-slate-400">{fmt(target - referrals)} more to go.</p>
      </div>
    );
  }

  let body: React.ReactNode;
  if (!contractLive || !mine) {
    body = <p className="text-sm text-emerald-300">Target reached. Claims open once the promo contract is live.</p>;
  } else if (mine.shipped) {
    body = <p className="text-sm text-emerald-300">Shipped ✓</p>;
  } else if (mine.claimed) {
    body = <p className="text-sm text-emerald-300">Claimed ✓ Delivery is arranged with the RicoMatrix team.</p>;
  } else if (mine.soldOut) {
    body = <p className="text-sm text-amber-300">You reached the target, but every {reward.title.toLowerCase()} has been taken.</p>;
  } else if (!mine.reached) {
    // The hub says this wallet qualifies, but the contract has not counted enough referrals yet.
    body = (
      <div className="space-y-2">
        <p className="text-sm text-amber-200">You qualify, but your referrals are not all recorded on-chain yet.</p>
        {canAct && (
          <button type="button" onClick={onRecord} disabled={busy !== null} className="rounded-lg bg-yellow-400 px-4 py-2 text-sm font-semibold text-black transition disabled:opacity-50">
            {busy === "record" ? "Recording…" : "Record my referrals"}
          </button>
        )}
      </div>
    );
  } else if (mine.released) {
    body = (
      <div className="space-y-2">
        <p className="text-sm text-emerald-300">
          {reward.key === "rico" ? "You can claim your RICO now." : `Slot #${fmt(mine.position)} (batch ${mine.batch}) is released. Claim it now.`}
        </p>
        {canAct ? (
          <button type="button" onClick={() => onClaim(reward)} disabled={busy !== null} className="rounded-lg bg-yellow-400 px-4 py-2 text-sm font-semibold text-black transition disabled:opacity-50">
            {claimBusy ? "Claiming…" : reward.key === "rico" ? "Claim 100 RICO" : "Claim my slot"}
          </button>
        ) : (
          <p className="text-xs text-slate-400">Connect this wallet to claim.</p>
        )}
      </div>
    );
  } else {
    const releaseAt = batchReleaseAt(reward, mine.batch);
    const eligible = live?.eligible ?? 0;
    body = (
      <p className="text-sm text-slate-200">
        You hold slot <b className="text-yellow-300">#{fmt(mine.position)}</b> in batch {mine.batch}. It releases when{" "}
        <b>{fmt(releaseAt)}</b> users are eligible ({fmt(Math.max(0, releaseAt - eligible))} to go).
      </p>
    );
  }

  return (
    <div className="mt-4 rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3">
      <p className="mb-1 text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-emerald-300">
        Target reached · {fmt(referrals)} referrals
      </p>
      {body}
      {contractLive && me.recorded && me.live > (reward.window === "iphone" ? me.recorded.total : me.recorded.food) && mine?.reached && (
        <p className="mt-2 text-xs text-amber-200">
          {fmt(me.live - (reward.window === "iphone" ? me.recorded.total : me.recorded.food))} of your referrals still need recording before{" "}
          {dateOf(endsAtFor(reward, config))}.
        </p>
      )}
    </div>
  );
}

export function RewardCard(props: Props) {
  const { reward, live, config, now } = props;
  const endsAt = endsAtFor(reward, config);
  const eligible = live?.eligible ?? 0;
  const hasBatches = reward.firstBatch !== null;
  const left = daysLeft(endsAt, now);
  const ended = left === "Ended";

  let batchLine = `Batch 1 releases at ${fmt(reward.firstBatch ?? 0)} eligible users, then every ${fmt(reward.batchSize ?? 0)}.`;
  if (live && live.eligible > 0) {
    const parts: string[] = [];
    if (live.nextRelease === 0) {
      parts.push(`All ${fmt(live.released)} slots released.`);
    } else {
      if (live.released > 0) parts.push(`${fmt(live.released)} slots released.`);
      parts.push(`Next batch at ${fmt(live.nextRelease)} eligible users (${fmt(Math.max(0, live.nextRelease - eligible))} to go).`);
    }
    batchLine = parts.join(" ");
  }

  return (
    <article className="theme-panel-soft flex flex-col rounded-2xl p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="flex h-12 w-12 items-center justify-center rounded-xl border border-yellow-500/30 bg-yellow-400/10 text-2xl" aria-hidden="true">
            {reward.emoji}
          </span>
          <div>
            <h3 className="text-base font-semibold text-slate-50">{reward.title}</h3>
            <p className="text-xs text-slate-400">{reward.prize}</p>
          </div>
        </div>
        <span className={`${CHIP} ${ended ? "border-slate-700 text-slate-400" : "border-yellow-500/40 text-yellow-300"}`}>{left || "—"}</span>
      </div>

      <p className="mt-4 text-sm text-slate-200">
        Refer <b className="text-yellow-300">{fmt(reward.target)}</b> {reward.target === 1 ? "user" : "users"} who reach Package 5.
      </p>
      <p className="text-xs text-slate-500">Counts until {dateOf(endsAt)}.</p>

      <div className="mt-4 space-y-3">
        {reward.cap !== null ? (
          <div>
            <div className="mb-1.5 flex items-baseline justify-between text-xs">
              <span className="text-slate-400">Slots taken</span>
              <span className="font-semibold text-slate-100">{fmt(eligible)} / {fmt(reward.cap)}</span>
            </div>
            <Bar value={eligible} max={reward.cap} />
          </div>
        ) : (
          <div className="flex items-baseline justify-between text-xs">
            <span className="text-slate-400">Eligible so far</span>
            <span className="font-semibold text-slate-100">{fmt(eligible)}</span>
          </div>
        )}

        {hasBatches ? (
          <p className="text-xs text-slate-400">{batchLine}</p>
        ) : (
          <p className="text-xs text-slate-400">No batches: eligible users claim as soon as they qualify.</p>
        )}

        {live && live.claimed > 0 && (
          <p className="text-xs text-slate-400">
            {fmt(live.claimed)} claimed{live.shipped > 0 ? ` · ${fmt(live.shipped)} shipped` : ""}.
          </p>
        )}
      </div>

      <MyStatus {...props} />
    </article>
  );
}
