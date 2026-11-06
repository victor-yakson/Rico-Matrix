"use client";

import { useState } from "react";
import { formatUnits } from "viem";
import { useLegacyStats, legacyPartners, legacyRicoWei } from "../../hooks/useLegacyStats";
import { RoyaltyTradingCard } from "./RoyaltyTradingCard";

export type Referral = { address: string; licenseId: number; partners: number };
export type RegisteredAccount = {
  ok: true;
  registered: true;
  address: string;
  licenseId: number;
  totalLicenses: number;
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
  // Unix seconds of the latest package purchase on any version; null when none is on record.
  lastPackageAt?: number | null;
  // Unix ms when this answer was read from the chain.
  asOf?: number;
  referrals: Referral[];
};
export type ProofResult =
  | { ok: false; error: string }
  | { ok: true; registered: false; licenseId: number; totalLicenses: number | null }
  | RegisteredAccount;

export const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;
export const money = (wei: string | bigint, digits = 2) => {
  const n = Number(formatUnits(BigInt(String(wei || "0")), 18));
  return n.toLocaleString(undefined, { minimumFractionDigits: digits, maximumFractionDigits: digits });
};

export const dateLabel = (ms: number) => new Date(ms).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });

// One short line shown above the details; the cards carry the numbers.
export function summarize(r: RegisteredAccount): string {
  const earned = money(BigInt(r.track1EarnedUSD) + BigInt(r.track2EarnedUSD));
  return `License #${r.licenseId} is registered and has earned $${earned} so far. Here's the summary:`;
}

const CARD = "rounded-[8px] border border-slate-800 bg-slate-900/40 p-3";

function Headline({ label, value, sub, accent }: { label: string; value: string; sub?: string; accent?: boolean }) {
  return (
    <div className="rounded-[8px] border border-slate-800 bg-slate-900/40 p-2.5">
      <p className="text-[0.6rem] font-semibold uppercase tracking-[0.14em] text-slate-500">{label}</p>
      <p className={`mt-1 break-words text-lg font-bold leading-tight tabular-nums ${accent ? "text-yellow-200" : "text-slate-50"}`}>{value}</p>
      {sub && <p className="mt-0.5 text-[0.7rem] leading-tight text-slate-500">{sub}</p>}
    </div>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-1.5 text-[0.8rem]">
      <span className="text-slate-400">{label}</span>
      <span className={`tabular-nums ${strong ? "font-semibold text-yellow-200" : "text-slate-100"}`}>{value}</span>
    </div>
  );
}

function CardTitle({ children }: { children: React.ReactNode }) {
  return <h3 className="mb-0.5 text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-yellow-300/90">{children}</h3>;
}

function TrackBar({ name, unlocked, earned, cycles }: { name: string; unlocked: number; earned: string; cycles: number }) {
  return (
    <div className="py-2">
      <div className="flex items-baseline justify-between gap-3 text-[0.8rem]">
        <span className="font-medium text-slate-100">
          {name} <span className="font-normal text-slate-500">· {unlocked} of 12 unlocked</span>
        </span>
        <span className="tabular-nums font-semibold text-yellow-200">${money(earned)}</span>
      </div>
      <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-slate-800">
        <div className="h-full rounded-full bg-gradient-to-r from-yellow-300 to-amber-500" style={{ width: `${(unlocked / 12) * 100}%` }} />
      </div>
      <p className="mt-1 text-[0.7rem] text-slate-500">
        {cycles} cycle{cycles === 1 ? "" : "s"} completed
      </p>
    </div>
  );
}

export function partnersFor(r: RegisteredAccount, legacy: ReturnType<typeof useLegacyStats>) {
  return r.partnersOnChain + legacyPartners(legacy, r.address);
}

const PREVIEW = 5;

// The full answer for one license: who it is, the headline numbers, then the detail.
export function AccountDetails({ r, onAsk }: { r: RegisteredAccount; onAsk: (id: number) => void }) {
  const legacy = useLegacyStats();
  const [showAll, setShowAll] = useState(false);
  const [copied, setCopied] = useState(false);
  const partners = partnersFor(r, legacy);
  const ricoLegacy = legacyRicoWei(legacy, r.address);
  const earnedTotal = BigInt(r.track1EarnedUSD) + BigInt(r.track2EarnedUSD);
  const cycles = r.track1Cycles + r.track2Cycles;
  const packages = r.track1Unlocked + r.track2Unlocked;
  const ricoPending = BigInt(r.ricoPending || "0");
  const referrals = showAll ? r.referrals : r.referrals.slice(0, PREVIEW);
  const lastBought = r.lastPackageAt
    ? new Date(r.lastPackageAt * 1000).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })
    : null;

  return (
    <div className="mt-3 space-y-2.5">
      {/* Who */}
      <div className="flex items-center justify-between gap-3 rounded-[8px] border border-yellow-500/25 bg-gradient-to-br from-yellow-500/[0.08] to-transparent p-3">
        <div className="min-w-0">
          <p className="text-[0.6rem] font-semibold uppercase tracking-[0.2em] text-yellow-300/80">License</p>
          <p className="text-2xl font-bold leading-tight tabular-nums text-slate-50">#{r.licenseId}</p>
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard?.writeText(r.address);
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            }}
            className="mt-1 min-h-8 font-mono text-xs text-slate-400 hover:text-yellow-200"
            title="Copy wallet address"
          >
            {short(r.address)} · {copied ? "copied" : "copy"}
          </button>
        </div>
        <div className="shrink-0 text-right text-sm">
          <p className="text-xs text-slate-500">Referred by</p>
          {r.referrerId > 0 ? (
            <button type="button" onClick={() => onAsk(r.referrerId)} className="min-h-8 font-semibold text-yellow-200 underline-offset-2 hover:underline">
              License #{r.referrerId}
            </button>
          ) : (
            <p className="text-slate-300">No one</p>
          )}
        </div>
      </div>

      {/* Headline numbers */}
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        <Headline label="Total earned" value={`$${money(earnedTotal)}`} sub={`${cycles} cycle${cycles === 1 ? "" : "s"}`} accent />
        <Headline label="RICO earned" value={money(BigInt(r.ricoTotal) + ricoLegacy)} sub={ricoPending > BigInt(0) ? `${money(ricoPending)} pending` : "all received"} />
        <Headline label="Partners" value={String(partners)} sub="direct referrals" />
        <Headline label="Packages" value={`${packages}/24`} sub={lastBought ? `last bought ${lastBought}` : "unlocked"} />
      </div>

      {/* Packages + royalty card */}
      <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-[240px_1fr]">
        {/* On phones the numbers come first and the card follows, centred. */}
        <div className="order-2 mx-auto w-full max-w-[260px] lg:order-1 lg:max-w-none">
          <RoyaltyTradingCard licenseId={r.licenseId} />
        </div>

        <div className="order-1 space-y-2.5 lg:order-2">
          <div className={CARD}>
            <CardTitle>Packages & earnings</CardTitle>
            <div className="divide-y divide-slate-800/80">
              <TrackBar name="X3" unlocked={r.track1Unlocked} earned={r.track1EarnedUSD} cycles={r.track1Cycles} />
              <TrackBar name="X6" unlocked={r.track2Unlocked} earned={r.track2EarnedUSD} cycles={r.track2Cycles} />
              <Row label="Last package bought" value={lastBought ?? (packages > 0 ? "Not on record" : "—")} />
            </div>
          </div>

          <div className={CARD}>
            <CardTitle>RICO</CardTitle>
            <div className="divide-y divide-slate-800/80">
              <Row label="Received" value={money(BigInt(r.ricoReceived) + ricoLegacy)} />
              <Row label="Pending" value={money(r.ricoPending)} />
            </div>
          </div>

          {r.teamSize !== null && (
            <div className={CARD}>
              <CardTitle>Team</CardTitle>
              <div className="divide-y divide-slate-800/80">
                <Row label="People in team" value={String(r.teamSize)} />
                <Row label="Team volume" value={`$${money(r.teamVolumeUSD ?? "0")}`} />
                <Row label="Direct legs" value={String(r.directLegs ?? 0)} />
              </div>
            </div>
          )}
        </div>
      </div>

      {r.asOf && <p className="px-1 text-[0.7rem] text-slate-500">Verified on-chain · {dateLabel(r.asOf)}</p>}

      {/* Referrals */}
      <div className={CARD}>
        <CardTitle>Direct referrals ({r.referrals.length})</CardTitle>
        {r.referrals.length === 0 ? (
          <p className="py-2 text-sm text-slate-500">No direct referrals on the current contracts yet.</p>
        ) : (
          <>
            <ul className="divide-y divide-slate-800/80">
              {referrals.map((ref) => (
                <li key={ref.address}>
                  <button
                    type="button"
                    onClick={() => onAsk(ref.licenseId)}
                    className="group flex min-h-11 w-full items-center gap-3 py-1.5 text-left text-[0.8rem]"
                  >
                    <span className="w-14 shrink-0 font-semibold sm:w-16 tabular-nums text-yellow-200">#{ref.licenseId}</span>
                    <span className="min-w-0 flex-1 truncate font-mono text-xs text-slate-400">{short(ref.address)}</span>
                    <span className="shrink-0 text-xs text-slate-500">
                      {ref.partners + legacyPartners(legacy, ref.address) === 1 ? "1 partner" : `${ref.partners + legacyPartners(legacy, ref.address)} partners`}
                    </span>
                    <span aria-hidden="true" className="text-slate-600 transition group-hover:translate-x-0.5 group-hover:text-yellow-200">
                      →
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            {r.referrals.length > PREVIEW && (
              <button
                type="button"
                onClick={() => setShowAll((v) => !v)}
                className="mt-2 text-xs font-semibold text-yellow-200 hover:underline"
              >
                {showAll ? "Show fewer" : `Show all ${r.referrals.length}`}
              </button>
            )}
          </>
        )}
        {partners > r.referrals.length && (
          <p className="mt-3 text-xs text-slate-500">The partner count also includes referrals counted on earlier versions of the protocol.</p>
        )}
      </div>
    </div>
  );
}
