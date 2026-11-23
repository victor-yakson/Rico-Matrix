import { useSyncExternalStore } from "react";

export const fmt = (n: number) => n.toLocaleString("en-US");
export const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;

// One fixed time zone, so the server and every visitor print the same date.
const DATE = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Lagos", day: "numeric", month: "long", year: "numeric" });
export const dateOf = (ms: number) => DATE.format(new Date(ms));

// A clock that ticks once a minute. The server (and first client render) answer 0, so nothing time-based
// is rendered until hydration has finished.
const subscribeClock = (cb: () => void) => {
  const t = setInterval(cb, 60_000);
  return () => clearInterval(t);
};
export const useNow = () =>
  useSyncExternalStore(
    subscribeClock,
    () => Math.floor(Date.now() / 60_000) * 60_000,
    () => 0,
  );

export function daysLeft(endsAt: number, now: number): string {
  if (!now) return "";
  const ms = endsAt - now;
  if (ms <= 0) return "Ended";
  const days = Math.ceil(ms / 86_400_000);
  return days === 1 ? "1 day left" : `${fmt(days)} days left`;
}
