"use client";

import { useEffect, useState } from "react";
import { RICO_PROMO } from "../../lib/promo";

export type PromoPool = { used: number; pool: number; fraction: number; exhausted: boolean };

const POLL_MS = 20_000;

/** The giveaway pool as read from the chain; null until the first answer (or when it can't be read). */
export function usePromoPool(): PromoPool | null {
  const [pool, setPool] = useState<PromoPool | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const res = await fetch("/api/promo/pool");
        const data = res.ok ? await res.json() : null;
        if (cancelled || !data?.ok) return;
        const total = Number(data.pool) || RICO_PROMO.poolRico;
        setPool({ used: data.used, pool: total, fraction: Math.min(1, data.used / total), exhausted: !!data.exhausted });
      } catch {
        // Keep the last known value.
      }
    };
    void load();
    const id = setInterval(load, POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, []);

  return pool;
}
