"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { useTranslations } from "next-intl";
import { FOOD_ENDS_AT, IPHONE_ENDS_AT } from "../../lib/festival";
import { useNow } from "../Festival/format";

// A slim announcement for the Festival Promo, pinned at the top of the dashboard. One tap goes to /bonus.
// Dismissing hides it for a day (kept in this browser only); it comes back after that, and disappears for good
// once the promo has ended.

const STORAGE_KEY = "rico-festival-banner-hidden-until";
const HIDE_FOR_MS = 24 * 60 * 60 * 1000;

const listeners = new Set<() => void>();
const subscribe = (cb: () => void) => {
  listeners.add(cb);
  window.addEventListener("storage", cb);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", cb);
  };
};
const readHiddenUntil = () => {
  try {
    return Number(window.localStorage.getItem(STORAGE_KEY)) || 0;
  } catch {
    return 0; // storage can be blocked; then it simply shows
  }
};
let memoryHiddenUntil = 0; // used when storage is unavailable
const snapshot = () => Math.max(readHiddenUntil(), memoryHiddenUntil);

const hide = () => {
  memoryHiddenUntil = Date.now() + HIDE_FOR_MS;
  try {
    window.localStorage.setItem(STORAGE_KEY, String(memoryHiddenUntil));
  } catch {
    // ignore: the in-memory copy still hides it for this visit
  }
  listeners.forEach((cb) => cb());
};

export function FestivalAnnouncement() {
  const t = useTranslations("Dashboard.festival");
  const reduce = useReducedMotion();
  const now = useNow();
  // 0 on the server and during hydration, so nothing flashes before the saved choice is known.
  const hiddenUntil = useSyncExternalStore(subscribe, snapshot, () => Number.MAX_SAFE_INTEGER);

  if (!now || now > IPHONE_ENDS_AT || now < hiddenUntil) return null;

  // Count down to the next deadline: the food promo first, then the iPhone.
  const endsAt = now <= FOOD_ENDS_AT ? FOOD_ENDS_AT : IPHONE_ENDS_AT;
  const days = Math.max(1, Math.ceil((endsAt - now) / 86_400_000));

  return (
    <motion.section
      initial={reduce ? false : { opacity: 0, y: -10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
      aria-label={t("kicker")}
      className="relative mb-5"
    >
      <Link
        href="/bonus"
        className="group relative flex flex-col gap-3 overflow-hidden rounded-2xl border border-rose-400/40 bg-[linear-gradient(110deg,rgba(225,29,72,0.26),rgba(10,12,18,0.96)_46%,rgba(22,163,74,0.2))] py-3.5 pl-4 pr-11 shadow-[0_18px_50px_-24px_rgba(244,63,94,0.7)] transition hover:border-rose-300/70 sm:flex-row sm:items-center sm:gap-5 sm:py-3"
      >
        {!reduce && (
          <motion.span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 -left-1/3 w-1/3 -skew-x-12 bg-gradient-to-r from-transparent via-white/10 to-transparent"
            animate={{ x: ["0%", "480%"] }}
            transition={{ duration: 3, repeat: Infinity, repeatDelay: 3.5, ease: "easeInOut" }}
          />
        )}

        <span className="relative hidden text-3xl leading-none sm:block" aria-hidden="true">
          🎄
        </span>

        <span className="relative min-w-0 flex-1">
          <span className="inline-flex items-center gap-2 text-[0.65rem] font-extrabold uppercase tracking-[0.22em] text-rose-200">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
            </span>
            <span className="sm:hidden" aria-hidden="true">
              🎄
            </span>
            {t("kicker")}
          </span>
          <span className="mt-0.5 block text-xl font-bold leading-tight tracking-tight text-white sm:text-2xl">{t("headline")}</span>
          <span className="mt-0.5 block text-sm leading-snug text-slate-300">{t("line")}</span>
        </span>

        <span className="relative flex shrink-0 flex-col gap-2 sm:items-end">
          <span className="flex items-center justify-between gap-3 sm:justify-end">
            <span className="text-lg tracking-widest" aria-hidden="true">
              🪙🛢️🍚📱
            </span>
            <span className="rounded-full border border-amber-300/30 bg-amber-300/10 px-2.5 py-0.5 text-[0.7rem] font-semibold text-amber-100">
              ⏳ {t("daysLeft", { count: days })}
            </span>
          </span>
          <span className="inline-flex items-center justify-center gap-1.5 rounded-full bg-gradient-to-r from-rose-500 via-red-500 to-amber-500 px-4 py-2 text-sm font-bold text-white shadow-lg shadow-rose-900/40 transition group-hover:brightness-110 group-active:scale-95">
            {t("cta")} <span aria-hidden="true">→</span>
          </span>
        </span>
      </Link>

      <button
        type="button"
        onClick={hide}
        aria-label={t("dismiss")}
        title={t("dismiss")}
        className="absolute right-2.5 top-2.5 flex h-7 w-7 items-center justify-center rounded-full border border-white/15 bg-black/40 text-sm text-white/70 transition hover:bg-black/70 hover:text-white"
      >
        ✕
      </button>
    </motion.section>
  );
}
