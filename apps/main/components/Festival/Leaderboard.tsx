"use client";

import { useState } from "react";
import { REWARDS, type Leader } from "../../lib/festival";
import { fmt, short } from "./format";

const MEDALS = ["🥇", "🥈", "🥉"];
const SHOWN = 5;

export function Leaderboard({ leaders, onPick }: { leaders: Leader[]; contractLive?: boolean; onPick: (address: string) => void }) {
  const [all, setAll] = useState(false);
  if (leaders.length === 0) return <p className="text-sm text-white/60">No one at Package 5 yet. Be first.</p>;
  const rows = all ? leaders : leaders.slice(0, SHOWN);
  return (
    <div className="space-y-2">
      <ol className="space-y-2">
        {rows.map((l, i) => (
          <li key={l.address}>
            <button type="button" onClick={() => onPick(l.address)} title="See this wallet's progress" className="fx-row w-full text-left transition hover:bg-white/[0.08]">
              <span className="w-7 shrink-0 text-center text-lg">{MEDALS[i] ?? <span className="text-sm text-white/40">{i + 1}</span>}</span>
              <span className="min-w-0 flex-1 truncate font-mono text-xs text-white/80">{short(l.address)}</span>
              <span className="shrink-0 text-base" aria-hidden="true">
                {REWARDS.filter((r) => l.reached.includes(r.key)).map((r) => (
                  <span key={r.key}>{r.emoji}</span>
                ))}
              </span>
              <b className="w-10 shrink-0 text-right text-lg tracking-tight text-white">{fmt(l.qualified)}</b>
            </button>
          </li>
        ))}
      </ol>
      {leaders.length > SHOWN && (
        <button type="button" onClick={() => setAll((v) => !v)} className="text-sm font-semibold text-amber-300 underline underline-offset-4">
          {all ? "Show less" : `Show top ${fmt(leaders.length)}`}
        </button>
      )}
    </div>
  );
}
