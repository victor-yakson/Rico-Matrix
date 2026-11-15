"use client";

import { useSyncExternalStore } from "react";

const subscribe = (notify: () => void) => {
  const id = setInterval(notify, 1000);
  return () => clearInterval(id);
};
const nowSeconds = () => Math.floor(Date.now() / 1000);
// The server and the first client render have no clock, so nothing mismatches on hydration.
const noClock = () => null;

export type EventCountdown = { days: number; hours: number; minutes: number; seconds: number; started: boolean };

/** Null until mounted; `started` once the gala day has arrived. */
export function useEventCountdown(startsAtMs: number): EventCountdown | null {
  const now = useSyncExternalStore(subscribe, nowSeconds, noClock);
  if (now === null || !startsAtMs) return null;
  const left = Math.floor(startsAtMs / 1000) - now;
  if (left <= 0) return { days: 0, hours: 0, minutes: 0, seconds: 0, started: true };
  return {
    days: Math.floor(left / 86400),
    hours: Math.floor((left % 86400) / 3600),
    minutes: Math.floor((left % 3600) / 60),
    seconds: left % 60,
    started: false,
  };
}
