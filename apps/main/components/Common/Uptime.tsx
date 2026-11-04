"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";

// RicoMatrix went live on 15 December 2025 (WAT).
export const LAUNCH_AT = Date.parse("2025-12-15T00:00:00+01:00");

const pad = (n: number) => String(n).padStart(2, "0");

/** Time since launch, ticking every second. Renders nothing until mounted (no hydration mismatch). */
export function useUptime() {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  if (now === null) return null;
  const s = Math.max(0, Math.floor((now - LAUNCH_AT) / 1000));
  return { days: Math.floor(s / 86400), hours: Math.floor((s % 86400) / 3600), minutes: Math.floor((s % 3600) / 60), seconds: s % 60 };
}

/** "325d 04h 12m 09s" with localized unit letters. */
export function UptimeValue({ className = "" }: { className?: string }) {
  const t = useTranslations("Uptime");
  const u = useUptime();
  if (!u) return <span className={className}>—</span>;
  return (
    <span className={`tabular-nums ${className}`} suppressHydrationWarning>
      {u.days.toLocaleString("en-US")}
      <small className="ml-px mr-1.5 text-[0.55em] font-medium opacity-60">{t("d")}</small>
      {pad(u.hours)}
      <small className="ml-px mr-1.5 text-[0.55em] font-medium opacity-60">{t("h")}</small>
      {pad(u.minutes)}
      <small className="ml-px mr-1.5 text-[0.55em] font-medium opacity-60">{t("m")}</small>
      {pad(u.seconds)}
      <small className="ml-px text-[0.55em] font-medium opacity-60">{t("s")}</small>
    </span>
  );
}

export function useLaunchLabel() {
  return useTranslations("Uptime")("since");
}
