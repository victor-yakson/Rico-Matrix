"use client";

import { useSyncExternalStore } from "react";
import { RICO_PROMO } from "../../lib/promo";

const subscribe = (notify: () => void) => {
  const id = setInterval(notify, 1000);
  return () => clearInterval(id);
};
const nowSeconds = () => Math.floor(Date.now() / 1000);
// The server and the first client render have no clock, so nothing mismatches on hydration.
const noClock = () => null;

export type PromoCountdown = {
  hours: number;
  minutes: number;
  seconds: number;
  /** Share of the 24 hours still left, 0 to 1. */
  fraction: number;
  finalHour: boolean;
};

/** Null until mounted and once the promo has closed. */
export function usePromoCountdown(): PromoCountdown | null {
  const now = useSyncExternalStore(subscribe, nowSeconds, noClock);
  if (now === null) return null;
  const left = Math.floor(RICO_PROMO.endsAt / 1000) - now;
  if (left <= 0) return null;
  return {
    hours: Math.floor(left / 3600),
    minutes: Math.floor((left % 3600) / 60),
    seconds: left % 60,
    fraction: Math.min(1, (left * 1000) / RICO_PROMO.durationMs),
    finalHour: left < 3600,
  };
}
