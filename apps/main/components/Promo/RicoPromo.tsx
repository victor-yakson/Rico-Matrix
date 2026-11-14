"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useTranslations } from "next-intl";
import { RICO_PROMO } from "../../lib/promo";
import { usePromoCountdown, type PromoCountdown } from "./usePromoCountdown";
import { usePromoPool, type PromoPool } from "./usePromoPool";

const pad = (n: number) => String(n).padStart(2, "0");

function Bolt({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M13.5 2 4 13.5h6.2L9.5 22 20 9.8h-6.4L13.5 2Z" />
    </svg>
  );
}

function Digit({ value, label, urgent, big }: { value: string; label: string; urgent: boolean; big?: boolean }) {
  return (
    <div className="flex flex-col items-center gap-1.5">
      <div
        className={`flex items-center justify-center rounded-[14px] border font-serif font-bold tabular-nums shadow-[inset_0_1px_0_rgba(255,255,255,0.25),0_12px_28px_-10px_rgba(0,0,0,0.7)] ${
          big ? "h-[4.5rem] w-[4.25rem] text-[2.6rem] sm:h-24 sm:w-24 sm:text-6xl" : "h-14 w-14 text-3xl"
        } ${
          urgent
            ? "border-red-300/60 bg-gradient-to-b from-red-400 to-red-700 text-white"
            : "border-[#ffe2a1]/70 bg-gradient-to-b from-[#ffe2a1] via-[#f1d285] to-[#c98f2e] text-[#120d04]"
        }`}
      >
        {value}
      </div>
      <span className={`text-[0.62rem] font-bold uppercase tracking-[0.22em] ${urgent ? "text-red-200" : "text-[#e6bd62]"}`}>{label}</span>
    </div>
  );
}

function Clock({ c, big }: { c: PromoCountdown; big?: boolean }) {
  const t = useTranslations("Dashboard.promo");
  const colon = (
    <span className={`pb-6 font-serif font-bold ${c.finalHour ? "text-red-300" : "text-[#f1d285]"} ${big ? "text-4xl" : "text-2xl"} animate-pulse`} aria-hidden="true">
      :
    </span>
  );
  return (
    <div className="flex items-center justify-center gap-2 sm:gap-3" role="timer" aria-label={`${pad(c.hours)}:${pad(c.minutes)}:${pad(c.seconds)}`}>
      <Digit value={pad(c.hours)} label={t("hours")} urgent={c.finalHour} big={big} />
      {colon}
      <Digit value={pad(c.minutes)} label={t("minutes")} urgent={c.finalHour} big={big} />
      {colon}
      <Digit value={pad(c.seconds)} label={t("seconds")} urgent={c.finalHour} big={big} />
    </div>
  );
}


function PoolBar({ pool, hot }: { pool: PromoPool | null; hot: boolean }) {
  const t = useTranslations("Dashboard.promo");
  if (!pool) return null;
  const pct = Math.round(pool.fraction * 100);
  const almost = pool.fraction >= 0.8;
  return (
    <div className="mt-4">
      <div className="mb-1.5 flex items-baseline justify-between gap-3 text-xs font-bold uppercase tracking-[0.14em]">
        <span className={almost || hot ? "text-red-200" : "text-[#e6bd62]"}>{almost ? t("almostGone") : t("poolClaimed")}</span>
        <span className="tabular-nums text-[#f6ecd4]">
          {Math.round(pool.used).toLocaleString("en-US")} / {pool.pool.toLocaleString("en-US")} <span className="text-[#d2c2a1]">$RICO</span> · {pct}%
        </span>
      </div>
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={pool.pool}
        aria-valuenow={Math.round(pool.used)}
        aria-label={t("poolClaimed")}
        className="relative h-4 overflow-hidden rounded-full border border-white/10 bg-black/50"
      >
        <div
          className={`h-full rounded-full transition-[width] duration-1000 ease-out ${
            almost ? "bg-gradient-to-r from-orange-500 via-red-500 to-red-400" : "bg-gradient-to-r from-[#d6a13c] via-[#f1d285] to-[#ffe2a1]"
          }`}
          style={{ width: `${Math.max(pct > 0 ? 3 : 0, pool.fraction * 100).toFixed(1)}%` }}
        />
      </div>
    </div>
  );
}

/** The big banner pinned to the top of the dashboard. */
export function PromoBanner() {
  const t = useTranslations("Dashboard.promo");
  const reduce = useReducedMotion();
  const c = usePromoCountdown();
  const pool = usePromoPool();
  if (!c) return null;

  // The pool is gone: the offer is over even though the clock is still running.
  if (pool?.exhausted) {
    return (
      <section className="mb-6 rounded-[22px] border border-white/10 bg-[#0d1017] p-5 text-center" aria-label={t("ended.title")}>
        <p className="font-serif text-2xl font-bold text-[#f6ecd4]">{t("ended.title")}</p>
        <p className="mt-1.5 text-sm text-[#d2c2a1]">{t("ended.text", { pool: pool.pool.toLocaleString("en-US") })}</p>
      </section>
    );
  }

  return (
    <motion.section
      initial={reduce ? false : { opacity: 0, y: -12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
      aria-label={t("badge")}
      className="relative mb-6 overflow-hidden rounded-[26px] border-2 border-[#f1d285]/70 bg-[radial-gradient(120%_120%_at_100%_0%,rgba(241,210,133,0.35),transparent_55%),radial-gradient(90%_100%_at_0%_100%,rgba(214,95,35,0.3),transparent_60%),linear-gradient(160deg,#241a08,#0b0d12_60%)] p-5 shadow-[0_0_0_1px_rgba(241,210,133,0.2),0_30px_80px_-20px_rgba(241,180,60,0.55)] sm:p-8"
    >
      {!reduce && (
        <motion.div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 -left-1/3 w-1/3 -skew-x-12 bg-gradient-to-r from-transparent via-white/15 to-transparent"
          animate={{ x: ["0%", "480%"] }}
          transition={{ duration: 3.2, repeat: Infinity, repeatDelay: 2.4, ease: "easeInOut" }}
        />
      )}

      <div className="relative flex flex-col items-center gap-5 text-center lg:flex-row lg:justify-between lg:text-left">
        <div className="max-w-xl">
          <span
            className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-[0.68rem] font-extrabold uppercase tracking-[0.24em] ${
              c.finalHour ? "border-red-300/60 bg-red-500/20 text-red-100" : "border-[#f1d285]/50 bg-[#f1d285]/10 text-[#ffe2a1]"
            }`}
          >
            <span className="relative flex h-2 w-2">
              <span className={`absolute inline-flex h-full w-full animate-ping rounded-full ${c.finalHour ? "bg-red-400" : "bg-emerald-400"}`} />
              <span className={`relative inline-flex h-2 w-2 rounded-full ${c.finalHour ? "bg-red-400" : "bg-emerald-400"}`} />
            </span>
            {c.finalHour ? t("finalHour") : t("badge")}
          </span>

          <h2 className="mt-3 font-serif text-[2.6rem] font-bold leading-[0.95] text-[#f6ecd4] sm:text-6xl">
            <span className="bg-gradient-to-r from-[#ffe2a1] via-[#f1d285] to-[#e08a2b] bg-clip-text text-transparent">2X $RICO</span>
          </h2>
          <p className="mt-3 text-base font-semibold text-[#f6ecd4] sm:text-lg">{t("subtitle")}</p>
          <p className="mt-1.5 text-sm text-[#d2c2a1]">{t("poolLine", { pool: RICO_PROMO.poolRico.toLocaleString("en-US") })}</p>
        </div>

        <div className="w-full max-w-md lg:w-auto">
          <p className={`mb-2 flex items-center justify-center gap-1.5 text-xs font-extrabold uppercase tracking-[0.22em] ${c.finalHour ? "text-red-200" : "text-[#e6bd62]"}`}>
            <Bolt className="h-3.5 w-3.5" />
            {t("endsIn")}
          </p>
          <Clock c={c} big />
          <PoolBar pool={pool} hot={c.finalHour} />
          <Link
            href="/chapters"
            className="mt-4 flex w-full items-center justify-center gap-2 rounded-[14px] bg-gradient-to-r from-[#ffe2a1] via-[#f1d285] to-[#d6a13c] px-6 py-3.5 text-base font-extrabold text-[#120d04] shadow-[0_14px_34px_-10px_rgba(241,210,133,0.8)] transition hover:brightness-110 active:scale-[0.98]"
          >
            <Bolt className="h-4 w-4" />
            {t("cta")}
          </Link>
        </div>
      </div>
    </motion.section>
  );
}

const DISMISS_KEY = `rico-promo-popup:${RICO_PROMO.endsAt}`;

/** Opens once per browser session while the promo runs. */
export function PromoPopup() {
  const t = useTranslations("Dashboard.promo");
  const reduce = useReducedMotion();
  const c = usePromoCountdown();
  const pool = usePromoPool();
  const [open, setOpen] = useState(false);
  const ctaRef = useRef<HTMLAnchorElement>(null);
  // Not live once the clock has run out or the pool is empty.
  const live = c !== null && !pool?.exhausted;

  useEffect(() => {
    if (!live) return;
    try {
      if (sessionStorage.getItem(DISMISS_KEY)) return;
    } catch {
      // Storage blocked: show it, it just won't be remembered.
    }
    const id = setTimeout(() => setOpen(true), 900);
    return () => clearTimeout(id);
  }, [live]);

  const close = useCallback(() => {
    setOpen(false);
    try {
      sessionStorage.setItem(DISMISS_KEY, "1");
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    ctaRef.current?.focus();
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, close]);

  const rows = [t("popup.p1"), t("popup.p6"), t("popup.p12")];

  return (
    <AnimatePresence>
      {open && c && live && (
        <motion.div
          key="promo-popup"
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={close}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="promo-title"
            onClick={(e) => e.stopPropagation()}
            initial={reduce ? false : { opacity: 0, scale: 0.88, y: 24 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94 }}
            transition={{ type: "spring", stiffness: 260, damping: 24 }}
            className="relative max-h-[92vh] w-full max-w-md overflow-y-auto rounded-[28px] border-2 border-[#f1d285]/70 bg-[radial-gradient(120%_80%_at_50%_0%,rgba(241,210,133,0.38),transparent_60%),linear-gradient(170deg,#241a08,#0b0d12_65%)] p-6 text-center shadow-[0_0_80px_-10px_rgba(241,180,60,0.6)]"
          >
            <button
              type="button"
              onClick={close}
              aria-label={t("close")}
              className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/5 text-lg leading-none text-[#d2c2a1] hover:text-white"
            >
              ×
            </button>

            <span
              className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-[0.68rem] font-extrabold uppercase tracking-[0.24em] ${
                c.finalHour ? "border-red-300/60 bg-red-500/20 text-red-100" : "border-[#f1d285]/50 bg-[#f1d285]/10 text-[#ffe2a1]"
              }`}
            >
              <Bolt className="h-3 w-3" />
              {c.finalHour ? t("finalHour") : t("badge")}
            </span>

            <h2 id="promo-title" className="mt-3 font-serif text-5xl font-bold leading-none">
              <span className="bg-gradient-to-r from-[#ffe2a1] via-[#f1d285] to-[#e08a2b] bg-clip-text text-transparent">2X $RICO</span>
            </h2>
            <p className="mt-2 text-base font-semibold text-[#f6ecd4]">{t("popup.title")}</p>

            <div className="mt-5">
              <p className={`mb-2 text-xs font-extrabold uppercase tracking-[0.22em] ${c.finalHour ? "text-red-200" : "text-[#e6bd62]"}`}>{t("endsIn")}</p>
              <Clock c={c} />
            </div>

            <div className="text-left">
              <PoolBar pool={pool} hot={c.finalHour} />
            </div>

            <ul className="mt-5 space-y-2 text-left">
              {rows.map((row) => (
                <li key={row} className="flex items-start gap-3 rounded-[12px] border border-[#f1d285]/20 bg-black/30 px-3.5 py-2.5 text-sm font-medium text-[#f6ecd4]">
                  <Bolt className="mt-0.5 h-4 w-4 shrink-0 text-[#f1d285]" />
                  {row}
                </li>
              ))}
            </ul>

            <p className="mt-4 text-xs leading-relaxed text-[#d2c2a1]">
              {t("popup.rules", { pool: RICO_PROMO.poolRico.toLocaleString("en-US") })}
            </p>

            <Link
              ref={ctaRef}
              href="/chapters"
              onClick={close}
              className="mt-5 flex w-full items-center justify-center gap-2 rounded-[14px] bg-gradient-to-r from-[#ffe2a1] via-[#f1d285] to-[#d6a13c] px-6 py-3.5 text-base font-extrabold text-[#120d04] shadow-[0_14px_34px_-10px_rgba(241,210,133,0.8)] transition hover:brightness-110 active:scale-[0.98]"
            >
              <Bolt className="h-4 w-4" />
              {t("cta")}
            </Link>
            <button type="button" onClick={close} className="mt-3 text-sm font-medium text-[#9b8760] hover:text-[#d2c2a1]">
              {t("later")}
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
