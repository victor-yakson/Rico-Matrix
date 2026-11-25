"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { useSignMessage } from "wagmi";
import { ACTION_READ_FESTIVAL_WINNERS, adminMessage } from "../../lib/adminAuth";
import { REWARDS, rewardByKey, type RewardKey } from "../../lib/festival";
import { CopyButton } from "./CopyButton";
import { csvCell } from "./EventGuestsTable";

type Winner = {
  reward: RewardKey;
  position: number;
  batch: number;
  wallet: string;
  released: boolean;
  claimed: boolean;
  shipped: boolean;
  estimate: boolean;
  contact: { name: string; phone: string; email: string; updatedAt: string } | null;
};
type Report = { live: boolean; winners: Winner[]; contactsTotal: number; missingContact: number };

const REUSE_MS = 4 * 60 * 1000;
const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;

function status(w: Winner) {
  if (w.estimate) return { text: "Estimate", tone: "border-slate-600 text-slate-300" };
  if (w.shipped) return { text: "Shipped", tone: "border-emerald-500/50 text-emerald-300" };
  if (w.claimed) return { text: "Claimed · to ship", tone: "border-yellow-500/50 text-yellow-300" };
  if (w.reward === "rico") return { text: "Can claim", tone: "border-sky-500/50 text-sky-300" };
  if (w.released) return { text: "Ready to claim", tone: "border-sky-500/50 text-sky-300" };
  return { text: "Waiting for batch", tone: "border-slate-600 text-slate-300" };
}

const waLink = (phone: string) => `https://wa.me/${phone.replace(/\D/g, "")}`;

/**
 * Festival prize winners with the contact details they saved, so the team can reach every one of them, including those
 * receiving physical prizes. The list is private: loading it asks the admin wallet for one signature.
 */
export function FestivalWinners() {
  const { signMessageAsync } = useSignMessage();
  const [report, setReport] = useState<Report | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [prize, setPrize] = useState<RewardKey | "all">("all");
  const [onlyMissing, setOnlyMissing] = useState(false);
  const [onlyToShip, setOnlyToShip] = useState(false);
  const [q, setQ] = useState("");
  const credential = useRef<{ issuedAt: number; signature: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      let cred = credential.current;
      if (!cred || Date.now() - cred.issuedAt > REUSE_MS) {
        const issuedAt = Date.now();
        const signature = await signMessageAsync({ message: adminMessage(ACTION_READ_FESTIVAL_WINNERS, issuedAt) });
        cred = { issuedAt, signature };
        credential.current = cred;
      }
      const res = await fetch("/api/admin/festival-winners", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(cred) });
      const json = (await res.json()) as { ok: boolean; error?: string } & Partial<Report>;
      if (!res.ok || !json.ok || !json.winners) {
        credential.current = null;
        throw new Error(json.error ?? "Could not load the winners.");
      }
      setReport({ live: Boolean(json.live), winners: json.winners, contactsTotal: json.contactsTotal ?? 0, missingContact: json.missingContact ?? 0 });
    } catch (e) {
      const err = e as { shortMessage?: string; message?: string };
      setError((err.shortMessage ?? err.message ?? "Could not load the winners.").split("\n")[0]);
    } finally {
      setLoading(false);
    }
  }, [signMessageAsync]);

  const shown = useMemo(() => {
    if (!report) return [];
    const needle = q.trim().toLowerCase();
    return report.winners.filter((w) => {
      if (prize !== "all" && w.reward !== prize) return false;
      if (onlyMissing && w.contact) return false;
      if (onlyToShip && !(w.claimed && !w.shipped && w.reward !== "rico")) return false;
      if (!needle) return true;
      return `${w.wallet} ${w.contact?.name ?? ""} ${w.contact?.phone ?? ""} ${w.contact?.email ?? ""}`.toLowerCase().includes(needle);
    });
  }, [report, prize, onlyMissing, onlyToShip, q]);

  const download = () => {
    const head = ["Prize", "Slot", "Batch", "Status", "Wallet", "Name", "Phone", "Email"];
    const lines = shown.map((w) => [rewardByKey(w.reward).title, String(w.position), String(w.batch || ""), status(w).text, w.wallet, w.contact?.name ?? "", w.contact?.phone ?? "", w.contact?.email ?? ""].map(csvCell).join(","));
    const blob = new Blob(["﻿" + [head.map(csvCell).join(","), ...lines].join("\r\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `rico-festival-winners-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const counts = report ? REWARDS.map((r) => [r, report.winners.filter((w) => w.reward === r.key).length] as const) : [];

  return (
    <div className="space-y-5">
      <div className="theme-panel-soft rounded-2xl p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold text-slate-50">Festival winners</h2>
            <p className="mt-1 max-w-2xl text-sm text-slate-400">
              Everyone holding a prize slot, with the name, phone and email they saved. Names and numbers are private, so loading asks your wallet for one
              free signature.
            </p>
          </div>
          <button type="button" onClick={() => void load()} disabled={loading} className="rounded-lg bg-yellow-400 px-5 py-2 text-sm font-semibold text-black transition disabled:opacity-50">
            {loading ? "Loading…" : report ? "Refresh" : "Load winners"}
          </button>
        </div>
        {error && <p className="mt-3 rounded-xl border border-rose-500/30 bg-rose-500/5 px-3 py-2 text-xs text-rose-200">{error}</p>}
      </div>

      {report && (
        <div className="theme-panel-soft space-y-4 rounded-2xl p-4 sm:p-5">
          {!report.live && (
            <p className="rounded-xl border border-amber-500/30 bg-amber-500/5 px-3 py-2 text-xs text-amber-200">
              The promo contract is not live yet. This is an estimate from the hub (who has reached each target); slot order and claim status become exact once it is deployed.
            </p>
          )}

          <div className="flex flex-wrap gap-2 text-xs">
            {counts.map(([r, n]) => (
              <span key={r.key} className="rounded-full border border-slate-700 px-3 py-1.5 text-slate-300">
                {r.emoji} {r.title} · {n}
              </span>
            ))}
            <span className="rounded-full border border-emerald-500/40 px-3 py-1.5 text-emerald-200">{report.contactsTotal} contacts saved</span>
            <span className={`rounded-full border px-3 py-1.5 ${report.missingContact ? "border-amber-500/50 text-amber-200" : "border-slate-700 text-slate-300"}`}>
              {report.missingContact} winners with no contact
            </span>
          </div>

          <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search wallet, name, phone or email" aria-label="Search winners" className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-950/60 px-3 py-2 text-sm text-slate-100 outline-none focus:border-yellow-400" />
            <select value={prize} onChange={(e) => setPrize(e.target.value as RewardKey | "all")} aria-label="Filter by prize" className="rounded-lg border border-slate-700 bg-slate-950/60 px-3 py-2 text-sm text-slate-100">
              <option value="all">All prizes</option>
              {REWARDS.map((r) => (
                <option key={r.key} value={r.key}>
                  {r.title}
                </option>
              ))}
            </select>
            <label className="flex items-center gap-2 text-sm text-slate-300">
              <input type="checkbox" checked={onlyMissing} onChange={(e) => setOnlyMissing(e.target.checked)} /> No contact
            </label>
            <label className="flex items-center gap-2 text-sm text-slate-300">
              <input type="checkbox" checked={onlyToShip} onChange={(e) => setOnlyToShip(e.target.checked)} /> To ship
            </label>
            <button type="button" onClick={download} disabled={shown.length === 0} className="rounded-lg border border-slate-700 px-4 py-2 text-sm font-semibold text-slate-200 transition hover:border-yellow-400 disabled:opacity-50">
              Download CSV ({shown.length})
            </button>
          </div>

          {shown.length === 0 ? (
            <p className="text-sm text-slate-400">{report.winners.length === 0 ? "No one holds a slot yet." : "No winners match these filters."}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[56rem] text-left text-sm">
                <thead className="text-xs text-slate-500">
                  <tr>
                    <th className="py-2 pr-4 font-medium">Prize</th>
                    <th className="py-2 pr-4 font-medium">Slot</th>
                    <th className="py-2 pr-4 font-medium">Status</th>
                    <th className="py-2 pr-4 font-medium">Wallet</th>
                    <th className="py-2 pr-4 font-medium">Name</th>
                    <th className="py-2 pr-4 font-medium">Phone</th>
                    <th className="py-2 font-medium">Email</th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((w) => {
                    const st = status(w);
                    return (
                      <tr key={`${w.reward}-${w.position}-${w.wallet}`} className="border-t border-slate-800/70 align-top">
                        <td className="py-2 pr-4 text-slate-100">
                          {rewardByKey(w.reward).emoji} {rewardByKey(w.reward).title}
                        </td>
                        <td className="py-2 pr-4 text-slate-300">
                          #{w.position}
                          {w.batch > 0 && <span className="text-slate-500"> · b{w.batch}</span>}
                        </td>
                        <td className="py-2 pr-4">
                          <span className={`rounded-full border px-2 py-0.5 text-xs ${st.tone}`}>{st.text}</span>
                        </td>
                        <td className="py-2 pr-4">
                          <span className="inline-flex items-center gap-2 font-mono text-xs text-cyan-300">
                            <a href={`https://bscscan.com/address/${w.wallet}`} target="_blank" rel="noreferrer" className="underline">
                              {short(w.wallet)}
                            </a>
                            <CopyButton value={w.wallet} />
                          </span>
                        </td>
                        {w.contact ? (
                          <>
                            <td className="py-2 pr-4 text-slate-100">{w.contact.name}</td>
                            <td className="py-2 pr-4 font-mono text-xs">
                              <a href={`tel:${w.contact.phone}`} className="text-slate-100 underline">
                                {w.contact.phone}
                              </a>{" "}
                              <a href={waLink(w.contact.phone)} target="_blank" rel="noreferrer" className="text-emerald-300 underline">
                                WhatsApp
                              </a>
                            </td>
                            <td className="py-2 text-xs">
                              <a href={`mailto:${w.contact.email}`} className="break-all text-slate-100 underline">
                                {w.contact.email}
                              </a>
                            </td>
                          </>
                        ) : (
                          <td colSpan={3} className="py-2 text-xs text-amber-300">
                            No contact details saved yet
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
