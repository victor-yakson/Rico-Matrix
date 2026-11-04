"use client";

import { useEffect } from "react";
import { useReadContract } from "wagmi";
import { formatUnits } from "viem";
import { franchiseHubContract } from "@rico-matrix/contracts";

// Gross sales before the v2.2 hub, which started its own counter at zero (the migration carried
// licenses over without adding USD). Measured on-chain as every stablecoin payment buyers sent to
// each old contract (USDT/USDC Transfer logs to the contract, no protocol or contract-to-contract
// moves). The same method on the v2.2 hub matches its totalGlobalSalesUSD counter.
//   V1   0x391F…3C89   $2,950.00    236 payments (matches its own chapter revenue counters)
//   V2   0xC512…0A7A  $116,895.00  6,445 payments
//   V3   0xDc5f…B454   $30,464.99  1,542 payments (USDT + USDC; its Ethereum/Polygon/Base spokes
//                                   never processed an order)
//   v2.0 0x3E67…7f7f       $20.00      3 payments
// Not counted: packages granted by admin boosts and RICO-token payments into V3 (not dollar sales).
export const LEGACY_SALES_USD = 150_330;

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
