"use client";

import { useState } from "react";
import { QUALIFYING_TIER, type FestivalMe } from "../../lib/festival";
import { fmt, short } from "./format";

const SHOWN = 25;

type Props = {
  me: FestivalMe;
  contractLive: boolean;
  canAct: boolean;
  busy: string | null;
  onRecord: (referees: string[]) => void;
};

function status(r: FestivalMe["referrals"][number], contractLive: boolean) {
  if (r.migrated) return { text: "Legacy wallet: does not count", tone: "text-slate-500" };
  if (r.qualifies && contractLive) {
    return r.counted ? { text: "Counted ✓", tone: "text-emerald-300" } : { text: "Qualified, not recorded yet", tone: "text-amber-300" };
  }
  if (r.qualifies) return { text: "Qualified ✓", tone: "text-emerald-300" };
  return { text: `Package ${r.tier} of ${QUALIFYING_TIER}`, tone: "text-slate-400" };
}

export function MyReferrals({ me, contractLive, canAct, busy, onRecord }: Props) {
  const [all, setAll] = useState(false);
  const rows = all ? me.referrals : me.referrals.slice(0, SHOWN);
  const unrecorded = contractLive ? me.referrals.filter((r) => r.qualifies && r.counted === false).map((r) => r.address) : [];

  if (!me.registered) {
    return <p className="text-sm text-slate-300">This wallet does not hold a RicoMatrix license, so it has no referrals.</p>;
  }

  return (
    <div className="space-y-4">
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          ["License", me.licenseId ? `#${fmt(me.licenseId)}` : "—"],
          ["Promo sign-ups", fmt(me.referrals.length)],
          ["Reached Package 5", fmt(me.live)],
          ["Recorded on-chain", me.recorded ? fmt(me.recorded.total) : "—"],
        ].map(([k, v]) => (
          <div key={k} className="rounded-xl border border-slate-800 bg-slate-950/50 p-3">
            <dt className="text-[0.65rem] font-semibold uppercase tracking-[0.14em] text-slate-500">{k}</dt>
            <dd className="mt-1 text-lg font-semibold text-slate-50">{v}</dd>
          </div>
        ))}
      </dl>

      {me.recorded?.barred && (
        <p className="rounded-xl border border-rose-500/30 bg-rose-500/5 px-3 py-2 text-sm text-rose-200">
          This wallet has been barred from the promo, so it cannot take a slot or claim.
        </p>
      )}

      {unrecorded.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-500/5 p-3">
          <p className="min-w-0 text-sm text-amber-100">
            {fmt(unrecorded.length)} qualified {unrecorded.length === 1 ? "referral is" : "referrals are"} not recorded on-chain yet. Only recorded
            referrals count towards a prize, and anyone can record them.
          </p>
          <button
            type="button"
            onClick={() => onRecord(unrecorded)}
            disabled={busy !== null || !canAct}
            title={canAct ? undefined : "Connect a wallet to record"}
            className="shrink-0 rounded-lg bg-yellow-400 px-4 py-2 text-sm font-semibold text-black transition disabled:opacity-50"
          >
            {busy === "record" ? "Recording…" : `Record ${fmt(unrecorded.length)}`}
          </button>
        </div>
      )}

      {me.referrals.length === 0 ? (
        <p className="text-sm text-slate-400">
          No one has signed up under this wallet since the promo began. Share your referral link to get started.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[26rem] text-left text-sm">
            <thead className="text-xs text-slate-500">
              <tr>
                <th className="py-2 pr-4 font-medium">License</th>
                <th className="py-2 pr-4 font-medium">Wallet</th>
                <th className="py-2 font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const s = status(r, contractLive);
                return (
                  <tr key={r.address} className="border-t border-slate-800/70">
                    <td className="py-2 pr-4 text-slate-200">#{fmt(r.licenseId)}</td>
                    <td className="py-2 pr-4 font-mono text-xs">
                      <a href={`https://bscscan.com/address/${r.address}`} target="_blank" rel="noreferrer" className="text-cyan-300 underline">
                        {short(r.address)}
                      </a>
                    </td>
                    <td className={`py-2 ${s.tone}`}>{s.text}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {me.referrals.length > SHOWN && (
            <button type="button" onClick={() => setAll((v) => !v)} className="mt-2 text-xs font-semibold text-yellow-300 underline">
              {all ? "Show fewer" : `Show all ${fmt(me.referrals.length)}`}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
