"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { formatUnits } from "viem";
import { Header } from "../../components/Navigation/AppHeader";
import { useLegacyStats, legacyPartners, legacyRicoWei } from "../../hooks/useLegacyStats";
import { RoyaltyTradingCard } from "../../components/Lookup/RoyaltyTradingCard";

type Referral = { address: string; licenseId: number; partners: number };
type LookupResult =
  | { ok: false; error: string }
  | { ok: true; registered: false; licenseId: number }
  | {
      ok: true;
      registered: true;
      address: string;
      licenseId: number;
      referrer: string;
      referrerId: number;
      partnersOnChain: number;
      track1Unlocked: number;
      track2Unlocked: number;
      track1EarnedUSD: string;
      track2EarnedUSD: string;
      track1Cycles: number;
      track2Cycles: number;
      royaltyAvailableUSD: string;
      royaltyClaimedUSD: string;
      royaltyShareBps: number;
      ricoTotal: string;
      ricoReceived: string;
      ricoPending: string;
      teamSize: number | null;
      teamVolumeUSD: string | null;
      directLegs: number | null;
      referrals: Referral[];
    };

const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;
const money = (wei: string | bigint, digits = 2) => {
  const n = Number(formatUnits(BigInt(String(wei || "0")), 18));
  return n.toLocaleString(undefined, { minimumFractionDigits: digits, maximumFractionDigits: digits });
};

function Stat({ label, value, sub, accent }: { label: string; value: string; sub?: string; accent?: boolean }) {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4">
      <p className="text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-slate-500">{label}</p>
      <p className={`mt-1 text-xl font-bold tabular-nums ${accent ? "text-yellow-200" : "text-slate-50"}`}>{value}</p>
      {sub && <p className="mt-0.5 text-xs text-slate-500">{sub}</p>}
    </div>
  );
}

function Section({ title, icon, children }: { title: string; icon: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-slate-800 bg-gradient-to-b from-slate-950 to-black p-5">
      <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold uppercase tracking-[0.16em] text-yellow-300/90">
        <span aria-hidden="true">{icon}</span>
        {title}
      </h2>
      {children}
    </section>
  );
}

function LookupInner() {
  const router = useRouter();
  const params = useSearchParams();
  const legacy = useLegacyStats();
  const queryId = params.get("id") ?? "";
  const [input, setInput] = useState(queryId);
  const [result, setResult] = useState<LookupResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  const run = useCallback(async (id: string) => {
    setLoading(true);
    setResult(null);
    try {
      const res = await fetch(`/api/lookup?id=${encodeURIComponent(id)}`);
      setResult((await res.json()) as LookupResult);
    } catch {
      setResult({ ok: false, error: "Network error. Please try again." });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setInput(queryId);
    if (queryId) void run(queryId);
  }, [queryId, run]);

  const lookup = (id: string | number) => {
    const v = String(id).trim().replace(/^#/, "");
    if (!v) return;
    router.push(`/lookup?id=${encodeURIComponent(v)}`);
  };

  const r = result && result.ok && result.registered ? result : null;
  const partners = r ? r.partnersOnChain + legacyPartners(legacy, r.address) : 0;
  const ricoLegacy = r ? legacyRicoWei(legacy, r.address) : BigInt(0);
  const earnedTotal = r ? BigInt(r.track1EarnedUSD) + BigInt(r.track2EarnedUSD) : BigInt(0);

  return (
    <div className="mx-auto max-w-5xl">
      <div className="mx-auto mb-8 max-w-2xl text-center">
        <p className="theme-kicker mb-3 justify-center">RicoMatrix • Public Lookup</p>
        <h1 className="theme-title mb-3 text-3xl md:text-4xl">Look up any account</h1>
        <p className="theme-copy text-sm md:text-base">
          Enter a license ID to see its packages, earnings, royalty, RICO and referrals — read live from BNB
          Smart Chain.
        </p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          lookup(input);
        }}
        className="mx-auto mb-8 flex max-w-2xl flex-col gap-2 sm:flex-row"
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="License ID, e.g. 1234"
          inputMode="numeric"
          spellCheck={false}
          autoComplete="off"
          className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 font-mono text-sm text-slate-100 outline-none transition focus:border-yellow-400/60"
        />
        <button
          type="submit"
          disabled={loading || !input.trim()}
          className="rounded-xl bg-gradient-to-r from-yellow-300 via-amber-400 to-yellow-500 px-6 py-3 text-sm font-semibold text-black transition hover:brightness-110 disabled:opacity-50"
        >
          {loading ? "Looking up…" : "Look up"}
        </button>
      </form>

      {loading && (
        <div className="flex justify-center py-16">
          <div className="h-10 w-10 animate-spin rounded-full border-2 border-yellow-400 border-t-transparent" />
        </div>
      )}

      {result && !result.ok && (
        <p className="mx-auto max-w-2xl rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-center text-sm text-red-200">
          {result.error}
        </p>
      )}

      {result && result.ok && !result.registered && (
        <p className="mx-auto max-w-2xl rounded-xl border border-slate-700 bg-slate-900/60 px-4 py-6 text-center text-sm text-slate-300">
          No RicoMatrix license has the ID <span className="font-mono">#{result.licenseId}</span>.
        </p>
      )}

      {r && (
        <div className="space-y-5">
          <div className="flex flex-col items-start justify-between gap-3 rounded-2xl border border-yellow-500/25 bg-gradient-to-br from-yellow-500/[0.08] via-slate-950 to-black p-5 sm:flex-row sm:items-center">
            <div>
              <p className="text-[0.65rem] font-semibold uppercase tracking-[0.2em] text-yellow-300/80">License #{r.licenseId}</p>
              <p className="mt-1 break-all font-mono text-sm text-slate-100">{r.address}</p>
            </div>
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard?.writeText(`${window.location.origin}/lookup?id=${r.licenseId}`);
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              }}
              className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-200 hover:border-yellow-500/40"
            >
              {copied ? "Link copied" : "Copy share link"}
            </button>
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-[360px_1fr]">
            <div className="lg:sticky lg:top-24 lg:self-start">
              <RoyaltyTradingCard licenseId={r.licenseId} />
            </div>

            <div className="space-y-5">
              <Section title="Account" icon="👤">
                <div className="grid grid-cols-2 gap-3">
                  <div className="col-span-2 rounded-xl border border-slate-800 bg-slate-900/50 p-4">
                    <p className="text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-slate-500">Referrer</p>
                    {r.referrerId > 0 ? (
                      <button
                        type="button"
                        onClick={() => lookup(r.referrerId)}
                        className="mt-1 break-all text-left font-mono text-sm text-yellow-200 underline-offset-2 hover:underline"
                      >
                        #{r.referrerId} · {r.referrer}
                      </button>
                    ) : (
                      <p className="mt-1 text-sm text-slate-500">None</p>
                    )}
                  </div>
                  <Stat label="Direct partners" value={String(partners)} accent />
                  <Stat label="Packages" value={`${r.track1Unlocked + r.track2Unlocked}/24`} sub={`X3 ${r.track1Unlocked}/12 · X6 ${r.track2Unlocked}/12`} />
                </div>
              </Section>

              <Section title="Earnings" icon="💰">
                <div className="grid grid-cols-2 gap-3">
                  <Stat label="Total earned" value={`$${money(earnedTotal)}`} accent />
                  <Stat label="Cycles" value={String(r.track1Cycles + r.track2Cycles)} sub={`X3 ${r.track1Cycles} · X6 ${r.track2Cycles}`} />
                  <Stat label="X3 Installation" value={`$${money(r.track1EarnedUSD)}`} />
                  <Stat label="X6 Installation" value={`$${money(r.track2EarnedUSD)}`} />
                </div>
              </Section>

              <Section title="RICO" icon="🪙">
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  <Stat label="Total earned" value={money(BigInt(r.ricoTotal) + ricoLegacy)} accent sub="RICO" />
                  <Stat label="Received" value={money(BigInt(r.ricoReceived) + ricoLegacy)} sub="RICO" />
                  <Stat label="Pending" value={money(r.ricoPending)} sub="RICO" />
                </div>
              </Section>
            </div>
          </div>

          {r.teamSize !== null && (
            <Section title="Team" icon="♛">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <Stat label="Team size" value={String(r.teamSize)} sub="since v2.2" />
                <Stat label="Team volume" value={`$${money(r.teamVolumeUSD ?? "0")}`} sub="since v2.2" />
                <Stat label="Direct legs" value={String(r.directLegs ?? 0)} />
              </div>
            </Section>
          )}

          <Section title={`Direct referrals (${r.referrals.length})`} icon="🤝">
            {r.referrals.length === 0 ? (
              <p className="text-sm text-slate-500">No direct referrals on the current contracts yet.</p>
            ) : (
              <div className="overflow-hidden rounded-xl border border-slate-800">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-900/70 text-[0.65rem] uppercase tracking-[0.14em] text-slate-500">
                    <tr>
                      <th className="px-4 py-2.5 font-semibold">License</th>
                      <th className="px-4 py-2.5 font-semibold">Wallet</th>
                      <th className="px-4 py-2.5 text-right font-semibold">Partners</th>
                    </tr>
                  </thead>
                  <tbody>
                    {r.referrals.map((ref) => (
                      <tr key={ref.address} className="border-t border-slate-800/80 hover:bg-slate-900/40">
                        <td className="px-4 py-2.5 text-slate-400 tabular-nums">#{ref.licenseId}</td>
                        <td className="px-4 py-2.5">
                          <button
                            type="button"
                            onClick={() => lookup(ref.licenseId)}
                            className="font-mono text-yellow-200 underline-offset-2 hover:underline"
                          >
                            <span className="sm:hidden">{short(ref.address)}</span>
                            <span className="hidden sm:inline">{ref.address}</span>
                          </button>
                        </td>
                        <td className="px-4 py-2.5 text-right text-slate-300 tabular-nums">
                          {ref.partners + legacyPartners(legacy, ref.address)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {partners > r.referrals.length && (
              <p className="mt-3 text-xs text-slate-500">
                The partner count also includes referrals counted on earlier versions of the protocol.
              </p>
            )}
          </Section>
        </div>
      )}
    </div>
  );
}

export default function LookupClient() {
  return (
    <>
      <Header />
      <div className="theme-shell theme-page-shell">
        <div className="theme-container px-4 sm:px-6 lg:px-8">
          <Suspense fallback={null}>
            <LookupInner />
          </Suspense>
        </div>
      </div>
    </>
  );
}
