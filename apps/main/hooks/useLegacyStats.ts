"use client";

import { useQuery } from "@tanstack/react-query";

// Values the pre-v2.2 contracts showed that the v2.2 migration could not carry on-chain:
//  - p: partners the old V2/V3 counters showed beyond the migrated (distinct-wallet) count. The hub
//       only accepts one seed per license, so this is added to the on-chain count for display.
//  - r: RICO already received on earlier versions (wei). The v2.2 farming vault can only import
//       claimable RICO, so received history lives here and is added to "received" and "total".
// Generated once from the old contracts (public/legacy-stats.json); it never changes.
export type LegacyEntry = { p?: number; r?: string; l?: number };
type LegacyFile = { data: Record<string, LegacyEntry>; leaders: string[] };

const EMPTY: LegacyFile = { data: {}, leaders: [] };

export const useLegacyStats = () => {
  const { data } = useQuery({
    queryKey: ["legacy-stats"],
    queryFn: async (): Promise<LegacyFile> => {
      const res = await fetch("/legacy-stats.json");
      if (!res.ok) return EMPTY;
      const json = (await res.json()) as Partial<LegacyFile>;
      return { data: json.data ?? {}, leaders: json.leaders ?? [] };
    },
    staleTime: Infinity,
    gcTime: Infinity,
    retry: 2,
  });
  return data ?? EMPTY;
};

export const legacyPartners = (stats: LegacyFile, address?: string) =>
  address ? (stats.data[address.toLowerCase()]?.p ?? 0) : 0;

export const legacyRicoWei = (stats: LegacyFile, address?: string) => {
  const r = address ? stats.data[address.toLowerCase()]?.r : undefined;
  try {
    return r ? BigInt(r) : BigInt(0);
  } catch {
    return BigInt(0);
  }
};
