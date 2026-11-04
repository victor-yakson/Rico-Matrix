"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { useGlobalSales } from "../../hooks/useGlobalSales";
import { UptimeValue } from "./Uptime";

const fmt = (n: number) => n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// Live lifetime sales counter (all versions). Counts up on first load and whenever a sale lands,
// and briefly shows the amount of the newest sale.
export function GlobalSalesTicker({ className = "" }: { className?: string }) {
  const t = useTranslations("GlobalSales");
  const tu = useTranslations("Uptime");
  const { totalUSD } = useGlobalSales();
  const [shown, setShown] = useState<number | null>(null);
  const [bump, setBump] = useState<number | null>(null);
  const prev = useRef<number | null>(null);

  useEffect(() => {
    if (totalUSD === null) return;
    const from = prev.current ?? Math.max(0, totalUSD * 0.9);
    const to = totalUSD;
    if (prev.current !== null && to > prev.current) {
      setBump(to - prev.current);
      setTimeout(() => setBump(null), 3_500);
    }
    prev.current = to;
    if (from === to || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      setShown(to);
      return;
    }
    let frame = 0;
    const start = performance.now();
    const duration = 1_400;
    const tick = (now: number) => {
      const p = Math.min((now - start) / duration, 1);
      setShown(from + (to - from) * (1 - Math.pow(1 - p, 3)));
      if (p < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [totalUSD]);

  return (
    <div
      className={`relative overflow-hidden rounded-3xl border border-[#f1d285]/25 bg-gradient-to-br from-[#131720] via-[#0b0d12] to-[#05070d] px-5 py-6 text-center shadow-[0_20px_50px_rgba(241,210,133,0.10)] sm:px-8 sm:py-8 ${className}`}
    >
      <div className="pointer-events-none absolute inset-x-0 -top-24 h-48 bg-[radial-gradient(circle_at_top,_rgba(241,210,133,0.18),_transparent_70%)]" />
      <div className="relative flex items-center justify-center gap-2 text-[0.68rem] font-semibold uppercase tracking-[0.3em] text-[#d6a13c]">
        <span className="relative flex h-2 w-2">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#f1d285] opacity-60" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-[#f1d285]" />
        </span>
        {t("kicker")}
      </div>
      <p className="relative mt-3 font-serif text-4xl font-semibold tabular-nums text-[#f6ecd4] sm:text-6xl">
        {shown === null ? <span className="inline-block h-[1em] w-64 animate-pulse rounded-lg bg-[#f1d285]/10 align-middle" /> : `$${fmt(shown)}`}
      </p>
      <p className="relative mt-2 text-sm text-[#d2c2a1]">{t("label")}</p>
      <p className="relative mt-1 text-xs text-[#9b8760]">{t("note")}</p>
      <p className="relative mt-4 inline-flex items-center gap-2 rounded-full border border-[#f1d285]/20 bg-black/30 px-3.5 py-1.5 text-xs text-[#d2c2a1]">
        <span className="font-semibold uppercase tracking-[0.18em] text-[#d6a13c]">{tu("title")}</span>
        <UptimeValue className="font-semibold text-[#f6ecd4]" />
      </p>
      {bump !== null && (
        <span className="absolute right-4 top-4 animate-bounce rounded-full border border-[#f1d285]/40 bg-[#f1d285]/10 px-3 py-1 text-xs font-semibold text-[#f1d285]">
          +${fmt(bump)}
        </span>
      )}
    </div>
  );
}
