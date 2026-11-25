"use client";

import type { CSSProperties, PointerEvent } from "react";
import { batchReleaseAt, endsAtFor, type FestivalConfig, type FestivalMe, type MyReward, type RewardDef, type RewardLive } from "../../lib/festival";
import { daysLeft, fmt } from "./format";
import { OBJECTS, POSE, Spinner } from "./Prize3D";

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
  /** Pops confetti when the prize icon is tapped. */
  onCelebrate?: () => void;
  /** The connected wallet has hit a target but has no contact details on file yet. */
  needsContact?: boolean;
};

// One accent per prize; it tints the glow, the number and the bar.
const ACCENT: Record<string, string> = { iphone: "#fb923c", rice: "#f43f5e", oil: "#fbbf24", rico: "#facc15" };
const LAYOUT: Record<string, string> = { iphone: "hero", rico: "wide", rice: "", oil: "" };

const BTN = "fx-btn fx-btn-primary fx-btn-sm";

function Bar({ value, max }: { value: number; max: number }) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  return (
    <div className="fx-bar" role="progressbar" aria-valuemin={0} aria-valuemax={max} aria-valuenow={Math.min(value, max)}>
      <i style={{ width: `${pct}%` }} />
    </div>
  );
}

/** What the viewed wallet can do about this prize right now. Kept to one short line. */
function MyStatus({ reward, live, me, mine, canAct, contractLive, busy, onClaim, onRecord, needsContact }: Omit<Props, "now" | "config" | "onCelebrate">) {
  if (!me) return null;
  const referrals = me.live;
  const target = reward.target;

  if (referrals < target) {
    return (
      <div className="mt-4 border-t border-white/10 pt-3">
        <div className="mb-1.5 flex justify-between text-xs text-white/60">
          <span>You</span>
          <b className="text-white">
            {fmt(referrals)} / {fmt(target)}
          </b>
        </div>
        <Bar value={referrals} max={target} />
      </div>
    );
  }

  let body: React.ReactNode;
  if (!contractLive || !mine) body = <p className="text-sm font-semibold text-emerald-300">✓ Target hit. Claims open soon.</p>;
  else if (mine.shipped) body = <p className="text-sm font-semibold text-emerald-300">✓ Shipped</p>;
  else if (mine.claimed) body = <p className="text-sm font-semibold text-emerald-300">✓ Claimed</p>;
  else if (mine.soldOut) body = <p className="text-sm font-semibold text-amber-300">Sold out</p>;
  else if (!mine.reached)
    body = (
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm text-amber-200">Record your referrals</span>
        {canAct && (
          <button type="button" onClick={onRecord} disabled={busy !== null} className={`${BTN} disabled:opacity-50`}>
            {busy === "record" ? "Recording…" : "Record"}
          </button>
        )}
      </div>
    );
  else if (mine.released)
    body = canAct ? (
      <button type="button" onClick={() => onClaim(reward)} disabled={busy !== null} className={`${BTN} disabled:opacity-50`}>
        {busy === `claim-${reward.key}` ? "Claiming…" : reward.key === "rico" ? "Claim 100 RICO" : "Claim my prize"} <span aria-hidden="true">→</span>
      </button>
    ) : (
      <p className="text-sm text-white/70">Ready. Connect this wallet to claim.</p>
    );
  else {
    const at = batchReleaseAt(reward, mine.batch);
    body = (
      <p className="text-sm text-white/80">
        Slot <b className="text-white">#{fmt(mine.position)}</b> · releases at {fmt(at)} ({fmt(Math.max(0, at - (live?.eligible ?? 0)))} to go)
      </p>
    );
  }
  return (
    <div className="mt-4 border-t border-white/10 pt-3">
      {body}
      {needsContact && (
        <a href="#contact" className="mt-2 inline-block text-sm font-semibold text-amber-300 underline underline-offset-4">
          Add your contact details →
        </a>
      )}
    </div>
  );
}

export function RewardCard(props: Props) {
  const { reward, live, config, now, onCelebrate } = props;
  const eligible = live?.eligible ?? 0;
  const left = daysLeft(endsAtFor(reward, config), now);

  // Soft light that follows the pointer across the tile.
  const spot = (e: PointerEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty("--mx", `${e.clientX - r.left}px`);
    e.currentTarget.style.setProperty("--my", `${e.clientY - r.top}px`);
  };

  let batch = `Batch 1 opens at ${fmt(reward.firstBatch ?? 0)}`;
  if (live && live.eligible > 0) {
    batch = live.nextRelease > 0 ? `Next batch at ${fmt(live.nextRelease)} · ${fmt(Math.max(0, live.nextRelease - eligible))} to go` : "All slots open";
  }

  return (
    <article className={`fx-tile fx-reveal ${LAYOUT[reward.key]}`} style={{ "--fx-accent": ACCENT[reward.key] } as CSSProperties} onPointerMove={spot}>
      <div className="flex items-start justify-between gap-2">
        <button type="button" onClick={onCelebrate} title="Pop some confetti" aria-label={`${reward.title}: pop some confetti`} className="fx-emoji">
          {reward.emoji}
        </button>
        {left && <span className="fx-pill">{left}</span>}
      </div>

      <p className="fx-big mt-5">{fmt(reward.target)}</p>
      <p className="mt-1 text-[0.7rem] font-semibold uppercase tracking-[0.2em] text-white/50">referrals to win</p>

      <h3 className="mt-4 text-xl font-bold leading-tight text-white">{reward.title}</h3>
      <p className="text-sm text-white/60">{reward.prize}</p>

      {reward.key === "iphone" && (
        <div className="fx-tile-visual" aria-hidden="true">
          <div className="h-full w-full" style={{ transform: "scale(0.82)" }}>
            <Spinner speed={POSE.iphone.speed} yaw={POSE.iphone.yaw} pitch={POSE.iphone.pitch}>
              {OBJECTS.iphone()}
            </Spinner>
          </div>
        </div>
      )}

      <div className="mt-auto pt-5">
        {reward.cap !== null ? (
          <>
            <div className="mb-1.5 flex justify-between text-xs text-white/60">
              <span>Slots left</span>
              <b className="text-white">
                {fmt(Math.max(0, reward.cap - eligible))} / {fmt(reward.cap)}
              </b>
            </div>
            <Bar value={eligible} max={reward.cap} />
          </>
        ) : (
          <p className="text-xs text-white/60">No limit · paid instantly</p>
        )}
        {reward.firstBatch !== null && <p className="mt-2 text-xs text-white/50">{batch}</p>}
        <MyStatus {...props} />
      </div>
    </article>
  );
}
