"use client";

import { useState } from "react";
import type { FestivalMe } from "../../lib/festival";
import { fmt, short } from "./format";

const SHOWN = 5;

type Props = {
  me: FestivalMe;
  contractLive: boolean;
  canAct: boolean;
  busy: string | null;
  /** The package a referee must reach to count (the contract's current setting). */
  tier: number;
  onRecord: (referees: string[]) => void;
};

function chip(r: FestivalMe["referrals"][number], contractLive: boolean, goal: number) {
  if (r.migrated) return { text: "Legacy · no count", tone: "text-white/40" };
  if (r.qualifies && contractLive) return r.counted ? { text: "Counted ✓", tone: "text-emerald-300" } : { text: "Not recorded", tone: "text-amber-300" };
  if (r.qualifies) return { text: "Package 5 ✓", tone: "text-emerald-300" };
  return { text: `Package ${r.tier}/${goal}`, tone: "text-white/60" };
}

export function MyReferrals({ me, contractLive, canAct, busy, tier, onRecord }: Props) {
  const [all, setAll] = useState(false);
  const rows = all ? me.referrals : me.referrals.slice(0, SHOWN);
  const unrecorded = contractLive ? me.referrals.filter((r) => r.qualifies && r.counted === false).map((r) => r.address) : [];

  if (!me.registered) return <p className="text-sm text-white/60">No license on this wallet yet.</p>;

  return (
    <div className="space-y-4">
      <dl className="grid grid-cols-3 gap-2.5">
        {[
          ["Sign-ups", fmt(me.referrals.length)],
          [`Package ${tier}`, fmt(me.live)],
          ["Recorded", me.recorded ? fmt(me.recorded.total) : "—"],
        ].map(([k, v]) => (
          <div key={k} className="rounded-2xl border border-white/10 bg-white/[0.04] px-3 py-2.5">
            <dt className="text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-white/50">{k}</dt>
            <dd className="mt-0.5 text-2xl font-bold tracking-tight text-white">{v}</dd>
          </div>
        ))}
      </dl>

      {me.recorded?.barred && <p className="rounded-2xl border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-200">This wallet is barred from the promo.</p>}

      {unrecorded.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-400/30 bg-amber-400/10 px-3 py-2.5">
          <p className="text-sm text-amber-100">{fmt(unrecorded.length)} not recorded yet</p>
          <button type="button" onClick={() => onRecord(unrecorded)} disabled={busy !== null || !canAct} title={canAct ? undefined : "Connect a wallet to record"} className="fx-btn fx-btn-primary fx-btn-sm disabled:opacity-50">
            {busy === "record" ? "Recording…" : `Record ${fmt(unrecorded.length)}`}
          </button>
        </div>
      )}

      {me.referrals.length === 0 ? (
        <p className="text-sm text-white/60">No sign-ups yet. Share your link.</p>
      ) : (
        <ul className="space-y-2">
          {rows.map((r) => {
            const c = chip(r, contractLive, tier);
            return (
              <li key={r.address} className="fx-row text-sm">
                <span className="w-14 shrink-0 font-semibold text-white">#{fmt(r.licenseId)}</span>
                <a href={`https://bscscan.com/address/${r.address}`} target="_blank" rel="noreferrer" className="min-w-0 flex-1 truncate font-mono text-xs text-sky-300 underline decoration-sky-300/40">
                  {short(r.address)}
                </a>
                <span className={`shrink-0 text-xs font-semibold ${c.tone}`}>{c.text}</span>
              </li>
            );
          })}
        </ul>
      )}
      {me.referrals.length > SHOWN && (
        <button type="button" onClick={() => setAll((v) => !v)} className="text-sm font-semibold text-amber-300 underline underline-offset-4">
          {all ? "Show less" : `Show all ${fmt(me.referrals.length)}`}
        </button>
      )}
    </div>
  );
}
