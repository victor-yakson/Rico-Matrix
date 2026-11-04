"use client";

import { useEffect } from "react";
import { useReadContract } from "wagmi";
import { formatUnits } from "viem";
import { franchiseHubContract } from "@rico-matrix/contracts";

// Gross package sales before the v2.2 hub, which started its own counter at zero (the migration
// carried licenses over without adding USD). Worked out once from the migration snapshots
// (data/migration_v2v3_first_migration.json, data/migration.json in the contracts repo):
// every license's unlocked packages priced at the version it was bought on.
//   V2 (0xC512…0A7A)   $65,830   1,070 licenses, 2.5/5/10…5120 per track
//   V3 (0xDc5f…B454)  $394,665   1,434 licenses, same prices
//   v2.0 (0x3E67…7f7f)     $20   2 new licenses + 1 upgrade, 2.5/10/20…10240
// The two old roots' gifted packages (2 × $20,475) are excluded: they were never sold.
export const LEGACY_SALES_USD = 460_515;

// Fired after a purchase in this app so the counter updates at once instead of on the next poll.
export const SALE_EVENT = "rico:sale";
export const announceSale = () => {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(SALE_EVENT));
};

// Lifetime sales in USD across every version: the legacy total plus the live v2.2 hub counter,
// which rises with every registration and package purchase. Works without a connected wallet.
export function useGlobalSales() {
  const { data, refetch, isLoading } = useReadContract({
    ...franchiseHubContract,
    functionName: "totalGlobalSalesUSD",
    query: { refetchInterval: 8_000, refetchIntervalInBackground: false },
  });

  useEffect(() => {
    const onSale = () => {
      // The purchase is mined but RPC nodes can lag a block or two; read again shortly after.
      void refetch();
      const t = setTimeout(() => void refetch(), 4_000);
      return () => clearTimeout(t);
    };
    window.addEventListener(SALE_EVENT, onSale);
    return () => window.removeEventListener(SALE_EVENT, onSale);
  }, [refetch]);

  const liveUSD = typeof data === "bigint" ? Number(formatUnits(data, 18)) : null;
  return {
    totalUSD: liveUSD === null ? null : LEGACY_SALES_USD + liveUSD,
    liveUSD,
    loading: isLoading,
  };
}
