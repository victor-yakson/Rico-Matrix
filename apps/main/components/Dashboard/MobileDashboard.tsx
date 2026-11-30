"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { formatUnits } from "viem";
import { useAccount } from "wagmi";
import { useTranslations } from "next-intl";
import { GrandMasterAvatar, GrandMasterSpotlight, GrandMasterTag } from "./GrandMaster";
import { personAt, titleForBoard, titleState } from "@/lib/grandMaster";
import { FRANCHISE_RICO_TOKEN_ADDRESS } from "@rico-matrix/contracts";
import { RICO_CLAIM_DISABLED, ROYALTY_CLAIMS_DISABLED } from "../../hooks/useQuantuMatrix";
import { useGlobalSales } from "../../hooks/useGlobalSales";
import { UptimeValue } from "../Common/Uptime";
import { ReferralTools } from "../Leads/ReferralTools";

// Phone-first dashboard: one glanceable money card, thumb-reach actions, compact tiles and
// tabbed leaderboards. Rendered below the md breakpoint; desktop keeps its own layout.

type Board = [string[], string[]] | null | undefined;

const money = (n: number) => n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const compact = (n: number) =>
  n >= 1_000_000 ? `${(n / 1_000_000).toFixed(2)}M` : n >= 10_000 ? `${(n / 1_000).toFixed(1)}K` : n.toLocaleString("en-US", { maximumFractionDigits: 0 });
const short = (a?: string) => (a ? `${a.slice(0, 6)}…${a.slice(-4)}` : "—");
const toNum = (v: unknown) => {
  const n = typeof v === "number" ? v : parseFloat(String(v ?? "0"));
  return Number.isFinite(n) ? n : 0;
};
const weiToNum = (v: unknown) => {
  try {
    return Number(formatUnits(BigInt(String(v ?? "0")), 18));
  } catch {
    return 0;
  }
};

const Ico = ({ d, size = 20 }: { d: React.ReactNode; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {d}
  </svg>
);
const I = {
  buy: <><path d="M12 3 3.5 7.5v9L12 21l8.5-4.5v-9L12 3Z" /><path d="M12 9v6M9 12h6" /></>,
  claim: <><path d="m3 8 4.5 4L12 5l4.5 7L21 8l-2 10H5L3 8Z" /></>,
  share: <><circle cx="18" cy="5" r="2.5" /><circle cx="6" cy="12" r="2.5" /><circle cx="18" cy="19" r="2.5" /><path d="m8.2 10.8 7.6-4.4M8.2 13.2l7.6 4.4" /></>,
  matrix: <><circle cx="12" cy="5" r="2" /><circle cx="5" cy="18" r="2" /><circle cx="19" cy="18" r="2" /><path d="M11 6.8 6 16.2M13 6.8l5 9.4" /></>,
  copy: <><rect x="8" y="8" width="12" height="12" rx="2.5" /><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" /></>,
  check: <path d="M5 12.5 9.5 17 19 7.5" />,
  arrow: <path d="M9 6l6 6-6 6" />,
};

function Tile({ label, value, sub, accent }: { label: string; value: React.ReactNode; sub?: React.ReactNode; accent?: boolean }) {
  return (
    <div className="rounded-[20px] border border-white/[0.07] bg-[#0d1017] p-4">
      <p className="text-[0.68rem] font-semibold uppercase tracking-[0.14em] text-[#857559]">{label}</p>
      <p className={`mt-1.5 font-serif text-[1.7rem] font-semibold leading-none tabular-nums ${accent ? "text-[#f1d285]" : "text-[#f6ecd4]"}`}>{value}</p>
      {sub ? <div className="mt-2 text-xs text-[#b9ab8c]">{sub}</div> : null}
    </div>
  );
}

export function MobileDashboard({
  userData,
  topEarners,
  topReferrers,
  onClaimRoyalty,
  isClaimingRoyalty,
  onClaimRico,
  isClaimingRico,
}: {
  userData: any;
  topEarners: Board;
  topReferrers: Board;
  onClaimRoyalty: () => void;
  isClaimingRoyalty: boolean;
  onClaimRico: () => void;
  isClaimingRico: boolean;
}) {
  const t = useTranslations("Dashboard.mobile");
  const { address } = useAccount();
  const { totalUSD } = useGlobalSales();
  const [copied, setCopied] = useState(false);
  const [tokenCopied, setTokenCopied] = useState(false);
  const [board, setBoard] = useState<"earners" | "referrers">("earners");

  const x3 = toNum(userData?.track1TotalEarned);
  const x6 = toNum(userData?.track2TotalEarned);
  const total = x3 + x6;
  const x3Share = total > 0 ? (x3 / total) * 100 : 0;
  const royalty = toNum(userData?.royaltyAvailable);
  const canClaimRoyalty = !ROYALTY_CLAIMS_DISABLED && royalty >= 0.5;
  const ricoTotal = toNum(userData?.ricoShouldHave);
  const ricoPending = toNum(userData?.ricoPending);
  const canClaimRico = ricoPending > 0 && !RICO_CLAIM_DISABLED;
  const t1 = Number(userData?.track1Unlocked || 0);
  const t2 = Number(userData?.track2Unlocked || 0);
  const packages = t1 + t2;
  const cycles = Number(userData?.track1TotalCycles || 0) + Number(userData?.track2TotalCycles || 0);
  const link = address && typeof window !== "undefined" ? `${window.location.origin}?ref=${address}` : "";

  const rows = useMemo(() => {
    const src = board === "earners" ? topEarners : topReferrers;
    const addrs = src?.[0] ?? [];
    const vals = src?.[1] ?? [];
    return addrs.slice(0, 5).map((a, i) => ({
      address: a,
      value: board === "earners" ? `$${compact(weiToNum(vals[i]))}` : String(vals[i] ?? "0"),
      you: !!address && a.toLowerCase() === address.toLowerCase(),
    }));
  }, [board, topEarners, topReferrers, address]);

  const copy = async () => {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      window.prompt(t("referral.copyPrompt"), link);
    }
  };
  const share = async () => {
    if (!link) return;
    if (navigator.share) {
      try {
        await navigator.share({ title: "RicoMatrix", text: t("referral.shareText"), url: link });
        return;
      } catch (e) {
        if ((e as Error)?.name === "AbortError") return;
      }
    }
    void copy();
  };

  const copyToken = async () => {
    try {
      await navigator.clipboard.writeText(FRANCHISE_RICO_TOKEN_ADDRESS);
      setTokenCopied(true);
      setTimeout(() => setTokenCopied(false), 1800);
    } catch {
      window.prompt(t("rico.tokenAddress"), FRANCHISE_RICO_TOKEN_ADDRESS);
    }
  };

  const actions = [
    { key: "buy", label: t("actions.buy"), icon: I.buy, href: "/chapters" },
    { key: "claim", label: t("actions.claim"), icon: I.claim, onClick: onClaimRoyalty, disabled: !canClaimRoyalty || isClaimingRoyalty, busy: isClaimingRoyalty },
    { key: "share", label: copied ? t("referral.copied") : t("actions.share"), icon: copied ? I.check : I.share, onClick: share },
    { key: "matrix", label: t("actions.matrix"), icon: I.matrix, href: "/matrix" },
  ];

  const enter = (i: number) => ({ initial: { opacity: 0, y: 14 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.45, delay: i * 0.06, ease: [0.22, 1, 0.36, 1] as const } });

  return (
    <div className="space-y-3.5 pb-2">
      {/* Greeting */}
      <motion.div {...enter(0)} className="flex items-end justify-between pt-1">
        <div>
          <p className="text-[0.7rem] font-semibold uppercase tracking-[0.2em] text-[#d6a13c]">{t("greeting")}</p>
          <h1 className="mt-1 font-serif text-[2rem] font-semibold leading-none text-[#f6ecd4]">
            {t("license", { id: userData?.readerId ?? "—" })}
          </h1>
        </div>
        <span className="mb-1 inline-flex items-center gap-1.5 rounded-full border border-emerald-400/25 bg-emerald-400/10 px-2.5 py-1 text-[0.68rem] font-semibold text-emerald-200">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
          {t("active")}
        </span>
      </motion.div>

      {/* Money card */}
      <motion.section
        {...enter(1)}
        className="relative overflow-hidden rounded-[28px] border border-[#f1d285]/25 bg-[radial-gradient(120%_90%_at_100%_0%,rgba(214,161,60,0.28),transparent_55%),linear-gradient(160deg,#1a160e,#0b0d12_55%)] p-5 shadow-[0_24px_60px_-20px_rgba(214,161,60,0.35)]"
      >
        <div className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-[#f1d285]/10 blur-2xl" />
        <p className="relative text-xs font-medium text-[#b9ab8c]">{t("totalEarned")}</p>
        <p className="relative mt-1 font-serif text-[2.75rem] font-semibold leading-none tracking-tight text-[#f6ecd4] tabular-nums">
          ${money(total)}
        </p>

        <div className="relative mt-4">
          <div className="flex h-2 overflow-hidden rounded-full bg-white/[0.06]">
            {total > 0 && (
              <>
                <span className="h-full bg-gradient-to-r from-[#ffe2a1] to-[#d6a13c]" style={{ width: `${x3Share}%` }} />
                <span className="h-full bg-[#a66b22]/70" style={{ width: `${100 - x3Share}%` }} />
              </>
            )}
          </div>
          <div className="mt-2 flex justify-between text-xs">
            <span className="text-[#b9ab8c]">
              <b className="font-semibold text-[#f1d285]">X3</b> ${money(x3)}
            </span>
            <span className="text-[#b9ab8c]">
              <b className="font-semibold text-[#d6a13c]">X6</b> ${money(x6)}
            </span>
          </div>
        </div>

        <div className="relative mt-5 grid grid-cols-4 gap-2">
          {actions.map((a) => {
            const body = (
              <>
                <span
                  className={`flex h-12 w-12 items-center justify-center rounded-2xl transition ${
                    a.key === "buy"
                      ? "bg-[linear-gradient(135deg,#ffe2a1,#f1d285_45%,#d6a13c)] text-[#120d04] shadow-[0_10px_24px_-8px_rgba(241,210,133,0.7)]"
                      : "border border-white/10 bg-white/[0.06] text-[#f1d285]"
                  } ${a.disabled ? "opacity-40" : ""}`}
                >
                  {a.busy ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" /> : <Ico d={a.icon} />}
                </span>
                <span className={`text-[0.7rem] font-medium ${a.disabled ? "text-[#857559]" : "text-[#f6ecd4]"}`}>{a.label}</span>
              </>
            );
            return a.href ? (
              <Link key={a.key} href={a.href} className="flex flex-col items-center gap-1.5 active:scale-95">
                {body}
              </Link>
            ) : (
              <button key={a.key} type="button" onClick={a.onClick} disabled={a.disabled} className="flex flex-col items-center gap-1.5 active:scale-95 disabled:cursor-not-allowed">
                {body}
              </button>
            );
          })}
        </div>
      </motion.section>

      {/* Tiles */}
      <motion.div {...enter(2)} className="grid grid-cols-2 gap-2.5">
        <Tile label={t("tiles.royalty")} value={`$${money(royalty)}`} accent={royalty > 0} sub={royalty >= 0.5 ? t("tiles.royaltyReady") : t("tiles.royaltyMin")} />
        <Tile
          label={t("tiles.packages")}
          value={
            <>
              {packages}
              <span className="text-base text-[#857559]">/24</span>
            </>
          }
          sub={
            <div className="flex gap-0.5">
              {Array.from({ length: 12 }, (_, i) => (
                <span key={i} className={`h-1.5 flex-1 rounded-full ${i < Math.min(t1, t2) ? "bg-[#f1d285]" : i < Math.max(t1, t2) ? "bg-[#a66b22]" : "bg-white/10"}`} />
              ))}
            </div>
          }
        />
        <Tile label={t("tiles.partners")} value={Number(userData?.partnersCount || 0).toLocaleString("en-US")} sub={t("tiles.partnersSub")} />
        <Tile label={t("tiles.cycles")} value={cycles.toLocaleString("en-US")} sub={t("tiles.cyclesSub")} />
      </motion.div>

      {/* RICO */}
      {(ricoTotal > 0 || ricoPending > 0) && (
        <motion.section {...enter(3)} className="rounded-[22px] border border-white/[0.07] bg-[#0d1017] p-4">
          <div className="flex items-center gap-4">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[conic-gradient(from_140deg,#ffe2a1,#d6a13c,#a66b22,#f1d285,#ffe2a1)] font-serif text-sm font-bold text-[#120d04]">
            RICO
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs text-[#857559]">{t("rico.earned")}</p>
            <p className="font-serif text-xl font-semibold text-[#f6ecd4] tabular-nums">{compact(ricoTotal)}</p>
            <p className="text-xs text-[#b9ab8c]">{t("rico.pending", { amount: compact(ricoPending) })}</p>
          </div>
          <button
            type="button"
            onClick={onClaimRico}
            disabled={!canClaimRico || isClaimingRico}
            className="h-10 shrink-0 rounded-full border border-[#f1d285]/40 px-4 text-sm font-semibold text-[#f1d285] disabled:opacity-40"
          >
            {isClaimingRico ? "…" : t("rico.claim")}
          </button>
          </div>

          <div className="mt-3.5 border-t border-white/[0.07] pt-3">
            <p className="text-xs text-[#857559]">{t("rico.tokenAddress")}</p>
            <div className="mt-2 flex items-center gap-2">
              <div className="min-w-0 flex-1 break-all rounded-xl border border-white/[0.08] bg-black/30 px-3 py-2 font-mono text-[0.7rem] leading-snug text-[#b9ab8c]">
                {FRANCHISE_RICO_TOKEN_ADDRESS}
              </div>
              <button
                type="button"
                onClick={copyToken}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.05] text-[#f1d285]"
                aria-label={t("rico.copyToken")}
              >
                <Ico d={tokenCopied ? I.check : I.copy} size={18} />
              </button>
            </div>
            <p className="mt-2 text-[0.7rem] text-[#857559]">{t("rico.tokenHint")}</p>
          </div>
        </motion.section>
      )}

      {/* Referral */}
      <motion.section {...enter(4)} className="rounded-[22px] border border-white/[0.07] bg-[#0d1017] p-4">
        <div className="flex items-center justify-between">
          <p className="text-sm font-semibold text-[#f6ecd4]">{t("referral.title")}</p>
          <span className="text-xs text-[#857559]">{t("referral.hint")}</span>
        </div>
        <div className="mt-3 flex items-center gap-2">
          <div className="min-w-0 flex-1 truncate rounded-xl border border-white/[0.08] bg-black/30 px-3 py-2.5 font-mono text-xs text-[#b9ab8c]">
            {link ? link.replace(/^https?:\/\//, "") : "—"}
          </div>
          <button type="button" onClick={copy} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.05] text-[#f1d285]" aria-label={t("referral.copy")}>
            <Ico d={copied ? I.check : I.copy} size={18} />
          </button>
          <button type="button" onClick={share} className="flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-[linear-gradient(135deg,#ffe2a1,#d6a13c)] px-3.5 text-sm font-semibold text-[#120d04]">
            <Ico d={I.share} size={16} />
            {t("actions.share")}
          </button>
        </div>
        <div className="mt-4 border-t border-white/[0.06] pt-4">
          <ReferralTools tone="gold" />
        </div>
      </motion.section>

      {/* Tracks */}
      <motion.section {...enter(5)} className="rounded-[22px] border border-white/[0.07] bg-[#0d1017] p-4">
        <p className="text-sm font-semibold text-[#f6ecd4]">{t("tracks.title")}</p>
        {[
          { name: "X3", unlocked: t1, earned: x3, cycles: Number(userData?.track1TotalCycles || 0) },
          { name: "X6", unlocked: t2, earned: x6, cycles: Number(userData?.track2TotalCycles || 0) },
        ].map((tr) => (
          <div key={tr.name} className="mt-3.5">
            <div className="flex items-baseline justify-between">
              <span className="text-sm font-semibold text-[#f1d285]">
                {tr.name} <span className="font-normal text-[#857559]">· {t("tracks.installation")}</span>
              </span>
              <span className="text-sm font-semibold text-[#f6ecd4] tabular-nums">${money(tr.earned)}</span>
            </div>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
              <span className="block h-full rounded-full bg-gradient-to-r from-[#a66b22] to-[#f1d285]" style={{ width: `${(tr.unlocked / 12) * 100}%` }} />
            </div>
            <div className="mt-1.5 flex justify-between text-xs text-[#857559]">
              <span>{t("tracks.packages", { n: tr.unlocked })}</span>
              <span>{t("tracks.cycles", { n: tr.cycles })}</span>
            </div>
          </div>
        ))}
      </motion.section>

      {/* Global sales */}
      <motion.section {...enter(6)} className="flex items-center justify-between rounded-[22px] border border-[#f1d285]/15 bg-[linear-gradient(90deg,rgba(241,210,133,0.07),transparent)] px-4 py-3.5">
        <div>
          <p className="flex items-center gap-1.5 text-[0.66rem] font-semibold uppercase tracking-[0.2em] text-[#d6a13c]">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
            {t("globalSales")}
          </p>
          <p className="mt-1 font-serif text-2xl font-semibold text-[#f6ecd4] tabular-nums">{totalUSD === null ? "—" : `$${Math.round(totalUSD).toLocaleString("en-US")}`}</p>
          <p className="mt-1 text-xs text-[#b9ab8c]">
            {t("uptime")} <UptimeValue className="font-semibold text-[#f1d285]" />
          </p>
        </div>
        <Link href="/proof" className="flex items-center gap-0.5 text-xs font-semibold text-[#f1d285]">
          {t("proof")}
          <Ico d={I.arrow} size={14} />
        </Link>
      </motion.section>

      {/* Leaderboards */}
      <motion.section {...enter(7)} className="rounded-[22px] border border-white/[0.07] bg-[#0d1017] p-4">
        <div className="grid grid-cols-2 rounded-full bg-black/40 p-1">
          {(["earners", "referrers"] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setBoard(k)}
              className={`rounded-full py-2 text-xs font-semibold transition ${board === k ? "bg-[#f1d285] text-[#120d04]" : "text-[#b9ab8c]"}`}
            >
              {t(`boards.${k}`)}
            </button>
          ))}
        </div>
        {rows.length > 0 ? (() => {
          const title = titleForBoard(board);
          const gm = titleState(title, rows.map((r) => r.address));
          return gm.current ? (
            <div className="mt-3">
              <GrandMasterSpotlight title={title} topAddress={gm.current} formatAddress={short} holderOffBoard={gm.formerOffBoard} />
            </div>
          ) : null;
        })() : null}
        <ol className="mt-3 space-y-1.5">
          {rows.length === 0 ? <li className="py-4 text-center text-sm text-[#857559]">{t("boards.empty")}</li> : null}
          {rows.map((r, i) => (
            <li
              key={r.address}
              className={`flex items-center gap-3 rounded-xl px-3 py-2.5 ${r.you ? "border border-[#f1d285]/40 bg-[#f1d285]/10" : "bg-white/[0.025]"}`}
            >
              <span
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                  i === 0 ? "bg-[#f1d285] text-[#120d04]" : i === 1 ? "bg-[#d2c2a1] text-[#120d04]" : i === 2 ? "bg-[#a66b22] text-[#f6ecd4]" : "bg-white/[0.06] text-[#b9ab8c]"
                }`}
              >
                {i + 1}
              </span>
              {(() => {
                const hit = personAt(titleForBoard(board), r.address);
                return hit ? <GrandMasterAvatar person={hit.person} size={32} crowned={hit.isHolder && i === 0} /> : null;
              })()}
              <span className="min-w-0 flex-1 truncate font-mono text-xs text-[#f6ecd4]">
                {short(r.address)}
                {r.you ? <span className="ml-2 font-sans text-[0.65rem] font-semibold text-[#f1d285]">{t("boards.you")}</span> : null}
                <span className="block truncate font-sans"><GrandMasterTag title={titleForBoard(board)} address={r.address} rank={i} /></span>
              </span>
              <span className="text-sm font-semibold text-[#f6ecd4] tabular-nums">{r.value}</span>
            </li>
          ))}
        </ol>
      </motion.section>
    </div>
  );
}
