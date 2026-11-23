"use client";

import { useCallback, useRef, useState } from "react";
import { useSignMessage } from "wagmi";
import { ACTION_READ_REGISTRATIONS, adminMessage } from "../../lib/adminAuth";
import { EventGuestsTable, type Guest } from "./EventGuestsTable";

// A signature is good for 5 minutes on the server; reuse it for refreshes a little under that.
const REUSE_MS = 4 * 60 * 1000;

/**
 * Gala guest list from Supabase. The list holds names and phone numbers, so the server only returns it to a request
 * signed by the admin wallet: one signature in the wallet, no password, nothing sent that could be replayed after 5 minutes.
 */
export function EventRegistrations() {
  const { signMessageAsync } = useSignMessage();
  const [rows, setRows] = useState<Guest[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [asOf, setAsOf] = useState<number | null>(null);
  const credential = useRef<{ issuedAt: number; signature: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      let cred = credential.current;
      if (!cred || Date.now() - cred.issuedAt > REUSE_MS) {
        const issuedAt = Date.now();
        const signature = await signMessageAsync({ message: adminMessage(ACTION_READ_REGISTRATIONS, issuedAt) });
        cred = { issuedAt, signature };
        credential.current = cred;
      }
      const res = await fetch("/api/admin/registrations", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(cred),
      });
      const json = (await res.json()) as { ok: boolean; rows?: Guest[]; error?: string; asOf?: number };
      if (!res.ok || !json.ok || !json.rows) {
        credential.current = null;
        throw new Error(json.error ?? "Could not load the guest list.");
      }
      setRows(json.rows);
      setAsOf(json.asOf ?? Date.now());
    } catch (e) {
      const err = e as { shortMessage?: string; message?: string };
      setError((err.shortMessage ?? err.message ?? "Could not load the guest list.").split("\n")[0]);
    } finally {
      setLoading(false);
    }
  }, [signMessageAsync]);

  return (
    <div className="space-y-5">
      <div className="theme-panel-soft rounded-2xl p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold text-slate-50">Gala guest list</h2>
            <p className="mt-1 max-w-2xl text-sm text-slate-400">
              Everyone who reserved a seat for the Abuja gala, straight from the database. It contains names and phone numbers, so loading it asks your
              wallet for one signature (it costs nothing and sends no transaction).
            </p>
          </div>
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading}
            className="rounded-lg bg-yellow-400 px-5 py-2 text-sm font-semibold text-black transition disabled:opacity-50"
          >
            {loading ? "Loading…" : rows ? "Refresh" : "Load guest list"}
          </button>
        </div>
        {error && <p className="mt-3 rounded-xl border border-rose-500/30 bg-rose-500/5 px-3 py-2 text-xs text-rose-200">{error}</p>}
        {asOf && <p className="mt-2 text-xs text-slate-500">Loaded {new Date(asOf).toLocaleTimeString()}.</p>}
      </div>

      {rows && (
        <div className="theme-panel-soft rounded-2xl p-4 sm:p-5">
          <EventGuestsTable rows={rows} />
        </div>
      )}
    </div>
  );
}
