"use client";

import { useMemo, useState } from "react";

export type Guest = { id: number; code: string; full_name: string; phone: string; state: string; lga: string; created_at: string };

const WHEN = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Lagos", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true });
const when = (iso: string) => {
  const t = Date.parse(iso.includes("T") ? iso : iso.replace(" ", "T"));
  return Number.isNaN(t) ? iso : WHEN.format(new Date(t));
};

// A cell that starts with = + - @ is run as a formula by spreadsheets, and guests type their own names.
export const csvCell = (v: string) => {
  const safe = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
  return `"${safe.replace(/"/g, '""')}"`;
};

export function guestsToCsv(rows: Guest[]) {
  const head = ["Code", "Full name", "Phone", "State", "Area council", "Registered (Lagos time)"];
  const lines = rows.map((r) => [r.code, r.full_name, r.phone, r.state, r.lga, when(r.created_at)].map(csvCell).join(","));
  return [head.map(csvCell).join(","), ...lines].join("\r\n");
}

/** The guest list: totals per area council, search, and a CSV download. Pure display, no data fetching. */
export function EventGuestsTable({ rows }: { rows: Guest[] }) {
  const [q, setQ] = useState("");

  const byLga = useMemo(() => {
    const m = new Map<string, number>();
    for (const r of rows) m.set(r.lga, (m.get(r.lga) ?? 0) + 1);
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }, [rows]);

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return rows;
    return rows.filter((r) => `${r.full_name} ${r.phone} ${r.code} ${r.lga}`.toLowerCase().includes(needle));
  }, [rows, q]);

  const download = () => {
    const blob = new Blob(["﻿" + guestsToCsv(shown)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `rico-gala-guests-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <span className="rounded-full border border-yellow-500/40 px-3 py-1.5 text-xs font-semibold text-yellow-200">{rows.length.toLocaleString("en-US")} registered</span>
        {byLga.map(([lga, n]) => (
          <span key={lga} className="rounded-full border border-slate-700 px-3 py-1.5 text-xs text-slate-300">
            {lga} · {n.toLocaleString("en-US")}
          </span>
        ))}
      </div>

      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search name, phone, ticket code or area council"
          aria-label="Search guests"
          className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-950/60 px-3 py-2 text-sm text-slate-100 outline-none focus:border-yellow-400"
        />
        <button type="button" onClick={download} disabled={shown.length === 0} className="rounded-lg border border-slate-700 px-4 py-2 text-sm font-semibold text-slate-200 transition hover:border-yellow-400 disabled:opacity-50">
          Download CSV{q.trim() ? ` (${shown.length.toLocaleString("en-US")})` : ""}
        </button>
      </div>

      {shown.length === 0 ? (
        <p className="text-sm text-slate-400">{rows.length === 0 ? "No one has reserved a seat yet." : "No guests match that search."}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[40rem] text-left text-sm">
            <thead className="text-xs text-slate-500">
              <tr>
                <th className="py-2 pr-4 font-medium">Code</th>
                <th className="py-2 pr-4 font-medium">Name</th>
                <th className="py-2 pr-4 font-medium">Phone</th>
                <th className="py-2 pr-4 font-medium">Area council</th>
                <th className="py-2 font-medium">Registered</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.id} className="border-t border-slate-800/70">
                  <td className="py-2 pr-4 font-mono text-xs text-yellow-200">{r.code}</td>
                  <td className="py-2 pr-4 text-slate-100">{r.full_name}</td>
                  <td className="py-2 pr-4 font-mono text-xs text-slate-200">{r.phone}</td>
                  <td className="py-2 pr-4 text-slate-300">{r.lga}</td>
                  <td className="py-2 text-xs text-slate-400">{when(r.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
