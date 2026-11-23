"use client";

import { REWARDS, rewardByKey, type Leader } from "../../lib/festival";
import { fmt, short } from "./format";

export function Leaderboard({ leaders, contractLive, onPick }: { leaders: Leader[]; contractLive: boolean; onPick: (address: string) => void }) {
  if (leaders.length === 0) {
    return <p className="text-sm text-slate-400">No one has a referral that reached Package 5 yet. The first to do it leads the board.</p>;
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[28rem] text-left text-sm">
        <thead className="text-xs text-slate-500">
          <tr>
            <th className="py-2 pr-3 font-medium">#</th>
            <th className="py-2 pr-4 font-medium">Referrer</th>
            <th className="py-2 pr-4 text-right font-medium">Qualified referrals</th>
            {contractLive && <th className="py-2 pr-4 text-right font-medium">Recorded</th>}
            <th className="py-2 font-medium">Prizes reached</th>
          </tr>
        </thead>
        <tbody>
          {leaders.map((l, i) => (
            <tr key={l.address} className="border-t border-slate-800/70">
              <td className="py-2 pr-3 text-slate-400">{i + 1}</td>
              <td className="py-2 pr-4">
                <button type="button" onClick={() => onPick(l.address)} className="font-mono text-xs text-cyan-300 underline" title="See this wallet's progress">
                  {short(l.address)}
                </button>
                {l.licenseId > 0 && <span className="ml-2 text-xs text-slate-500">#{fmt(l.licenseId)}</span>}
              </td>
              <td className="py-2 pr-4 text-right font-semibold text-slate-50">{fmt(l.qualified)}</td>
              {contractLive && <td className="py-2 pr-4 text-right text-slate-300">{fmt(l.recordedTotal ?? 0)}</td>}
              <td className="py-2 text-lg" aria-label={l.reached.map((k) => rewardByKey(k).title).join(", ") || "None yet"}>
                {l.reached.length ? REWARDS.filter((r) => l.reached.includes(r.key)).map((r) => <span key={r.key} title={r.title}>{r.emoji}</span>) : <span className="text-xs text-slate-600">None yet</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
