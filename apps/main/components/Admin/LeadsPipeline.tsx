"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSignMessage } from "wagmi";
import { ACTION_LEADS_ADMIN, adminMessage } from "../../lib/adminAuth";
import { HEARD_FROM, LEAD_QUALITIES, LEAD_STATUSES, countryName } from "../../lib/leadData";
import { whatsappLink } from "../../lib/leads";
import type { CloserRow, LeadRow, Overview } from "../../lib/leadsServer";
import { CopyButton } from "./CopyButton";
import { csvCell } from "./EventGuestsTable";

// The closing pipeline for management. Everything here is private (names, phones, emails), so loading asks the admin wallet
// for one signature, which covers reading and updating for a few minutes. While that signature is fresh the view refreshes
// itself every 20 seconds.

const REUSE_MS = 4 * 60 * 1000;
const LIVE_MS = 20_000;
const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;
const pct = (n: number, d: number) => (d ? `${Math.round((n / d) * 100)}%` : "0%");
const when = (iso: string) => new Date(iso).toLocaleString("en-GB", { timeZone: "Africa/Lagos", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true });
const heardLabel = (k: string | null) => HEARD_FROM.find((h) => h.key === k)?.label ?? k ?? "—";
const statusLabel = (k: string) => LEAD_STATUSES.find((s) => s.key === k)?.label ?? k;

const SELECT = "rounded-lg border border-slate-700 bg-slate-950/70 px-2 py-1.5 text-xs text-slate-100 outline-none focus:border-yellow-400";
const INPUT = "rounded-lg border border-slate-700 bg-slate-950/60 px-3 py-2 text-sm text-slate-100 outline-none focus:border-yellow-400";
const TILE = "rounded-xl border border-slate-800 bg-slate-950/50 px-3 py-2.5";

type Event = { at: string; type: string; actor: string | null; data: Record<string, unknown> | null };
type Filters = { status: string; src: string; closerId: string; q: string };

function Tile({ label, value, sub }: { label: string; value: string | number; sub?: string }) {
  return (
    <div className={TILE}>
      <p className="text-[0.65rem] font-semibold uppercase tracking-[0.14em] text-slate-500">{label}</p>
      <p className="mt-0.5 text-xl font-semibold text-slate-50">{value}</p>
      {sub && <p className="text-[0.7rem] text-slate-500">{sub}</p>}
    </div>
  );
}

function Breakdown({ title, rows }: { title: string; rows: { key: string; leads: number; converted: number }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.leads));
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-950/40 p-3">
      <h4 className="mb-2 text-xs font-semibold uppercase tracking-[0.14em] text-yellow-300">{title}</h4>
      {rows.length === 0 ? (
        <p className="text-xs text-slate-500">Nothing yet.</p>
      ) : (
        <ul className="space-y-1.5">
          {rows.slice(0, 8).map((r) => (
            <li key={r.key} className="text-xs">
              <div className="flex justify-between text-slate-300">
                <span>{r.key}</span>
                <span className="tabular-nums">
                  {r.leads} · <span className="text-emerald-300">{r.converted}</span> ({pct(r.converted, r.leads)})
                </span>
              </div>
              <div className="mt-0.5 h-1.5 overflow-hidden rounded-full bg-slate-800">
                <div className="h-full rounded-full bg-yellow-400" style={{ width: `${(r.leads / max) * 100}%` }} />
              </div>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-2 text-[0.65rem] text-slate-600">leads · converted (rate)</p>
    </div>
  );
}

export function LeadsPipeline() {
  const { signMessageAsync } = useSignMessage();
  const cred = useRef<{ issuedAt: number; signature: string } | null>(null);
  const [overview, setOverview] = useState<Overview | null>(null);
  const [closers, setClosers] = useState<CloserRow[]>([]);
  const [rows, setRows] = useState<LeadRow[]>([]);
  const [total, setTotal] = useState(0);
  const [filters, setFilters] = useState<Filters>({ status: "", src: "", closerId: "", q: "" });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [live, setLive] = useState(false);
  const [asOf, setAsOf] = useState<number | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [events, setEvents] = useState<Event[]>([]);
  const [note, setNote] = useState("");
  const [closerForm, setCloserForm] = useState({ name: "", chat: "" });
  const [syncMsg, setSyncMsg] = useState<string | null>(null);

  const closerName = useMemo(() => new Map(closers.map((c) => [c.id, c.name])), [closers]);

  /** Calls the admin API, asking the wallet for a signature only when the last one is too old. */
  const call = useCallback(
    async (op: string, body: Record<string, unknown> = {}, quiet = false) => {
      let c = cred.current;
      if (!c || Date.now() - c.issuedAt > REUSE_MS) {
        if (quiet) throw new Error("expired");
        const issuedAt = Date.now();
        const signature = await signMessageAsync({ message: adminMessage(ACTION_LEADS_ADMIN, issuedAt) });
        c = { issuedAt, signature };
        cred.current = c;
      }
      const res = await fetch("/api/admin/leads", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...c, op, ...body }) });
      const json = (await res.json()) as { ok: boolean; error?: string } & Record<string, unknown>;
      if (!res.ok || !json.ok) {
        if (res.status === 401) cred.current = null;
        throw new Error(json.error ?? "The request failed.");
      }
      return json;
    },
    [signMessageAsync],
  );

  const load = useCallback(
    async (quiet = false, f: Filters = filters) => {
      if (!quiet) setLoading(true);
      setError(null);
      try {
        const [o, l] = await Promise.all([
          call("overview", {}, quiet),
          call("list", { status: f.status, src: f.src, closerId: f.closerId, q: f.q, limit: 200 }, quiet),
        ]);
        setOverview(o.overview as Overview);
        setClosers(o.closers as CloserRow[]);
        setRows(l.rows as LeadRow[]);
        setTotal(l.total as number);
        setAsOf(Date.now());
      } catch (e) {
        const err = e as { shortMessage?: string; message?: string };
        if (quiet) setLive(false); // the signature ran out: stop refreshing instead of prompting
        else setError((err.shortMessage ?? err.message ?? "Could not load the leads.").split("\n")[0]);
      } finally {
        if (!quiet) setLoading(false);
      }
    },
    [call, filters],
  );

  // Live view: refresh while the signature is fresh.
  useEffect(() => {
    if (!live) return;
    const id = setInterval(() => void load(true), LIVE_MS);
    return () => clearInterval(id);
  }, [live, load]);

  const sync = async () => {
    setSyncMsg("Checking the chain…");
    try {
      const r = await call("sync", { limit: 200 });
      setSyncMsg(`Checked ${r.checked} linked leads, ${r.converted} newly converted.`);
      await load(true);
    } catch (e) {
      setSyncMsg((e as Error).message);
    }
  };

  const update = async (id: string, patch: Record<string, unknown>) => {
    try {
      const r = await call("update", { id, ...patch });
      setRows((rs) => rs.map((x) => (x.id === id ? (r.lead as LeadRow) : x)));
      if (open === id) await openLead(id, true);
      void load(true);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const openLead = async (id: string, keep = false) => {
    if (!keep && open === id) return setOpen(null);
    setOpen(id);
    try {
      const r = await call("events", { id });
      setEvents(r.events as Event[]);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const addNote = async (id: string) => {
    if (!note.trim()) return;
    await update(id, { note });
    setNote("");
  };

  const saveCloser = async (input: { id?: string; name: string; telegramChatId?: string; active?: boolean }) => {
    try {
      const r = await call("closer.save", input);
      setClosers(r.closers as CloserRow[]);
      setCloserForm({ name: "", chat: "" });
      void load(true);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const applyFilters = (patch: Partial<Filters>) => {
    const next = { ...filters, ...patch };
    setFilters(next);
    if (overview) void load(false, next);
  };

  const exportCsv = async () => {
    try {
      const out: LeadRow[] = [];
      for (let offset = 0; offset < 5000; offset += 1000) {
        const r = await call("list", { status: filters.status, src: filters.src, closerId: filters.closerId, q: filters.q, limit: 1000, offset });
        out.push(...(r.rows as LeadRow[]));
        if ((r.rows as LeadRow[]).length < 1000) break;
      }
      const head = ["Created", "Name", "Phone", "Email", "Country", "State/City", "Age", "Heard from", "Channel", "Origin", "Referrer license", "Referrer wallet", "Closer", "Status", "Quality", "Wallet", "License", "Highest package", "Notes"];
      const lines = out.map((l) =>
        [l.created_at, l.full_name, l.phone, l.email, countryName(l.country), l.state_city, l.age_bracket, heardLabel(l.heard_from), l.src ?? "", l.origin, l.referrer_license_id ?? "", l.referrer_wallet ?? "", l.closer_id ? (closerName.get(l.closer_id) ?? "") : "", statusLabel(l.status), l.quality, l.wallet ?? "", l.license_id ?? "", l.highest_package ?? "", l.notes ?? ""]
          .map((v) => csvCell(String(v)))
          .join(","),
      );
      const blob = new Blob(["﻿" + [head.map(csvCell).join(","), ...lines].join("\r\n")], { type: "text/csv;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `rico-leads-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const o = overview;
  const channels = useMemo(() => o?.bySrc.map((s) => s.key) ?? [], [o]);

  return (
    <div className="space-y-5">
      <div className="theme-panel-soft rounded-2xl p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold text-slate-50">Lead pipeline</h2>
            <p className="mt-1 max-w-2xl text-sm text-slate-400">
              Every lead from the sign-up form, the member prospect portal and wallet profiles: who brought them, which channel works, who is working them, and who has converted
              (checked against the chain). Names, phones and emails are private, so loading asks your wallet for one free signature.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => void load()} disabled={loading} className="rounded-lg bg-yellow-400 px-4 py-2 text-sm font-semibold text-black transition disabled:opacity-50">
              {loading ? "Loading…" : o ? "Refresh" : "Load pipeline"}
            </button>
            {o && (
              <>
                <label className="flex items-center gap-2 text-xs text-slate-300">
                  <input type="checkbox" checked={live} onChange={(e) => setLive(e.target.checked)} /> Live
                </label>
                <button type="button" onClick={() => void sync()} className="rounded-lg border border-slate-700 px-3 py-2 text-xs font-semibold text-slate-200 hover:border-yellow-400">
                  Sync conversions
                </button>
                <button type="button" onClick={() => void exportCsv()} className="rounded-lg border border-slate-700 px-3 py-2 text-xs font-semibold text-slate-200 hover:border-yellow-400">
                  Export CSV
                </button>
              </>
            )}
          </div>
        </div>
        {error && <p className="mt-3 rounded-xl border border-rose-500/30 bg-rose-500/5 px-3 py-2 text-xs text-rose-200">{error}</p>}
        {syncMsg && <p className="mt-2 text-xs text-slate-400">{syncMsg}</p>}
        {asOf && <p className="mt-2 text-xs text-slate-500">Updated {new Date(asOf).toLocaleTimeString()}{live ? " · refreshing every 20s while your signature is fresh" : ""}</p>}
      </div>

      {o && (
        <>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-6">
            <Tile label="Total leads" value={o.total} sub={`${o.last24h} in 24h · ${o.last7d} in 7d`} />
            {LEAD_STATUSES.map((s) => (
              <Tile key={s.key} label={s.label} value={o.byStatus[s.key] ?? 0} />
            ))}
            <Tile label="Conversion" value={`${(o.conversionRate * 100).toFixed(1)}%`} sub="of all leads" />
            <Tile label="Unassigned" value={o.unassigned} sub="open, no closer" />
            <Tile label="Profile coverage" value={`${o.coverage.percent.toFixed(1)}%`} sub={`${o.coverage.profiles} of ${o.coverage.members.toLocaleString("en-US")} members`} />
            <Tile label="Hot / warm" value={`${o.byQuality.hot ?? 0} / ${o.byQuality.warm ?? 0}`} sub={`${o.byQuality.unrated ?? 0} unrated`} />
          </div>

          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
            <Breakdown title="By channel" rows={o.bySrc} />
            <Breakdown title="How they heard" rows={o.byHeard.map((r) => ({ ...r, key: heardLabel(r.key) }))} />
            <Breakdown title="By source" rows={o.byOrigin} />
            <div className="rounded-xl border border-slate-800 bg-slate-950/40 p-3">
              <h4 className="mb-2 text-xs font-semibold uppercase tracking-[0.14em] text-yellow-300">Top referrers</h4>
              {o.topReferrers.length === 0 ? (
                <p className="text-xs text-slate-500">Nothing yet.</p>
              ) : (
                <ul className="space-y-1 text-xs text-slate-300">
                  {o.topReferrers.slice(0, 8).map((r) => (
                    <li key={r.wallet} className="flex justify-between gap-2">
                      <span className="font-mono">
                        #{r.licenseId ?? "?"} <span className="text-slate-500">{short(r.wallet)}</span>
                      </span>
                      <span className="tabular-nums">
                        {r.leads} · <span className="text-emerald-300">{r.converted}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          <div className="theme-panel-soft rounded-2xl p-4 sm:p-5">
            <h3 className="text-sm font-semibold text-slate-50">Closers</h3>
            <p className="mt-1 text-xs text-slate-400">
              New leads go to the active closer with the fewest open leads, and they are told on Telegram. To get alerts, message the bot once, then enter that chat&apos;s numeric id.
            </p>
            <ul className="mt-3 space-y-2">
              {o.byCloser.map((c) => {
                const row = closers.find((x) => x.id === c.id);
                return (
                  <li key={c.id} className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-800 px-3 py-2 text-sm">
                    <span className="min-w-0 flex-1 font-semibold text-slate-100">{c.name}</span>
                    <span className="text-xs text-slate-400">
                      {c.open} open · {c.total} total · <span className="text-emerald-300">{c.converted}</span> converted ({pct(c.converted, c.total)})
                    </span>
                    <span className="text-xs text-slate-500">{row?.telegram_chat_id ? "Telegram on" : "no Telegram"}</span>
                    <label className="flex items-center gap-1.5 text-xs text-slate-300">
                      <input type="checkbox" checked={row?.active ?? false} onChange={(e) => void saveCloser({ id: c.id, name: c.name, telegramChatId: row?.telegram_chat_id ?? undefined, active: e.target.checked })} /> Active
                    </label>
                  </li>
                );
              })}
              {o.byCloser.length === 0 && <li className="text-xs text-amber-300">No closers yet. Add one so new leads are assigned and the team is notified.</li>}
            </ul>
            <form
              className="mt-3 flex flex-col gap-2 sm:flex-row"
              onSubmit={(e) => {
                e.preventDefault();
                void saveCloser({ name: closerForm.name, telegramChatId: closerForm.chat });
              }}
            >
              <input className={`${INPUT} sm:w-56`} placeholder="Closer's name" value={closerForm.name} onChange={(e) => setCloserForm((f) => ({ ...f, name: e.target.value }))} maxLength={80} />
              <input className={`${INPUT} sm:w-60`} placeholder="Telegram chat id (optional)" value={closerForm.chat} onChange={(e) => setCloserForm((f) => ({ ...f, chat: e.target.value }))} inputMode="numeric" />
              <button type="submit" disabled={!closerForm.name.trim()} className="rounded-lg border border-slate-700 px-4 py-2 text-sm font-semibold text-slate-200 hover:border-yellow-400 disabled:opacity-50">
                Add closer
              </button>
            </form>
          </div>

          <div className="theme-panel-soft space-y-3 rounded-2xl p-4 sm:p-5">
            <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
              <input className={`${INPUT} min-w-0 flex-1`} placeholder="Search name, phone, email or city" value={filters.q} onChange={(e) => setFilters((f) => ({ ...f, q: e.target.value }))} onKeyDown={(e) => e.key === "Enter" && applyFilters({})} />
              <select className={SELECT} value={filters.status} onChange={(e) => applyFilters({ status: e.target.value })} aria-label="Status">
                <option value="">All statuses</option>
                {LEAD_STATUSES.map((s) => (
                  <option key={s.key} value={s.key}>
                    {s.label}
                  </option>
                ))}
              </select>
              <select className={SELECT} value={filters.src} onChange={(e) => applyFilters({ src: e.target.value })} aria-label="Channel">
                <option value="">All channels</option>
                {channels.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <select className={SELECT} value={filters.closerId} onChange={(e) => applyFilters({ closerId: e.target.value })} aria-label="Closer">
                <option value="">All closers</option>
                <option value="(none)">Unassigned</option>
                {closers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <button type="button" onClick={() => applyFilters({})} className="rounded-lg border border-slate-700 px-3 py-2 text-xs font-semibold text-slate-200 hover:border-yellow-400">
                Search
              </button>
            </div>
            <p className="text-xs text-slate-500">
              Showing {rows.length} of {total}
            </p>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[64rem] text-left text-sm">
                <thead className="text-xs text-slate-500">
                  <tr>
                    <th className="py-2 pr-3 font-medium">Lead</th>
                    <th className="py-2 pr-3 font-medium">Contact</th>
                    <th className="py-2 pr-3 font-medium">Where / how</th>
                    <th className="py-2 pr-3 font-medium">Referrer</th>
                    <th className="py-2 pr-3 font-medium">Closer</th>
                    <th className="py-2 pr-3 font-medium">Status</th>
                    <th className="py-2 pr-3 font-medium">Quality</th>
                    <th className="py-2 font-medium">Chain</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((l) => (
                    <FragmentRow key={l.id}>
                      <tr className="border-t border-slate-800/70 align-top">
                        <td className="py-2 pr-3">
                          <button type="button" onClick={() => void openLead(l.id)} className="text-left font-semibold text-slate-100 underline decoration-slate-600 underline-offset-2 hover:text-yellow-300">
                            {l.full_name}
                          </button>
                          <p className="text-xs text-slate-500">{when(l.created_at)}</p>
                        </td>
                        <td className="py-2 pr-3 text-xs">
                          <a href={whatsappLink(l.phone)} target="_blank" rel="noreferrer" className="font-mono text-emerald-300 underline">
                            {l.phone}
                          </a>
                          <p>
                            <a href={`mailto:${l.email}`} className="break-all text-slate-300 underline">
                              {l.email}
                            </a>
                          </p>
                        </td>
                        <td className="py-2 pr-3 text-xs text-slate-300">
                          {countryName(l.country)}, {l.state_city}
                          <p className="text-slate-500">
                            {l.age_bracket} · {heardLabel(l.heard_from)} · {l.src ?? "—"} · {l.origin}
                          </p>
                        </td>
                        <td className="py-2 pr-3 text-xs">
                          {l.referrer_license_id ? (
                            <span className="font-mono text-slate-200">
                              #{l.referrer_license_id}
                              {l.referrer_locked_until && Date.parse(l.referrer_locked_until) > (asOf ?? 0) && !l.license_id ? <span className="ml-1 text-amber-300">locked</span> : null}
                            </span>
                          ) : (
                            <span className="text-slate-500">direct</span>
                          )}
                        </td>
                        <td className="py-2 pr-3">
                          <select className={SELECT} value={l.closer_id ?? ""} onChange={(e) => void update(l.id, { closerId: e.target.value || null })} aria-label={`Closer for ${l.full_name}`}>
                            <option value="">Unassigned</option>
                            {closers.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.name}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-2 pr-3">
                          <select className={SELECT} value={l.status} onChange={(e) => void update(l.id, { status: e.target.value })} aria-label={`Status for ${l.full_name}`}>
                            {LEAD_STATUSES.map((s) => (
                              <option key={s.key} value={s.key}>
                                {s.label}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-2 pr-3">
                          <select className={SELECT} value={l.quality} onChange={(e) => void update(l.id, { quality: e.target.value })} aria-label={`Quality for ${l.full_name}`}>
                            {LEAD_QUALITIES.map((q) => (
                              <option key={q} value={q}>
                                {q}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-2 text-xs">
                          {l.wallet ? (
                            <span className="inline-flex items-center gap-1.5 font-mono text-cyan-300">
                              {short(l.wallet)}
                              <CopyButton value={l.wallet} />
                            </span>
                          ) : (
                            <span className="text-slate-500">no wallet yet</span>
                          )}
                          {l.license_id ? (
                            <p className="text-emerald-300">
                              license #{l.license_id} · Package {l.highest_package ?? "?"}
                            </p>
                          ) : null}
                        </td>
                      </tr>
                      {open === l.id && (
                        <tr className="bg-slate-950/40">
                          <td colSpan={8} className="px-3 py-3">
                            <div className="grid gap-4 lg:grid-cols-2">
                              <div>
                                <p className="mb-1 text-xs font-semibold text-yellow-300">Add a note</p>
                                <div className="flex gap-2">
                                  <input className={`${INPUT} min-w-0 flex-1`} placeholder="What happened on the call?" value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} />
                                  <button type="button" onClick={() => void addNote(l.id)} disabled={!note.trim()} className="rounded-lg border border-slate-700 px-3 py-2 text-xs font-semibold text-slate-200 hover:border-yellow-400 disabled:opacity-50">
                                    Save
                                  </button>
                                </div>
                                {(l.notes || l.how_they_know) && (
                                  <p className="mt-2 text-xs text-slate-400">
                                    {l.how_they_know ? `Knows them: ${l.how_they_know}. ` : ""}
                                    {l.notes}
                                  </p>
                                )}
                              </div>
                              <div>
                                <p className="mb-1 text-xs font-semibold text-yellow-300">Timeline</p>
                                <ul className="max-h-48 space-y-1 overflow-y-auto text-xs text-slate-300">
                                  {events.map((e, i) => (
                                    <li key={i}>
                                      <span className="text-slate-500">{when(e.at)}</span> <b>{e.type.replace(/_/g, " ")}</b>
                                      {e.data ? <span className="text-slate-400"> {summarise(e.data)}</span> : null}
                                    </li>
                                  ))}
                                  {events.length === 0 && <li className="text-slate-500">No events yet.</li>}
                                </ul>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </FragmentRow>
                  ))}
                </tbody>
              </table>
              {rows.length === 0 && <p className="py-4 text-sm text-slate-400">No leads match these filters.</p>}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

// A keyed wrapper so a data row and its detail row stay together.
function FragmentRow({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}

const summarise = (d: Record<string, unknown>) =>
  Object.entries(d)
    .filter(([, v]) => v !== null && v !== undefined && v !== "")
    .map(([k, v]) => `${k}: ${typeof v === "object" ? JSON.stringify(v) : String(v)}`)
    .join(" · ");
