import { useReadContract } from "wagmi";
import { RICO_MATRIX_HUB_ABI } from "./ricoMatrixAbi";
import { BSC_RICO_MATRIX_V3_HUB_ADDRESS } from "./constants";

export type ReaderSummary = {
  exists: boolean;
  track1Unlocked: number;
  track2Unlocked: number;
  ricoShouldHave: string;
  ricoSent: string;
};

const EMPTY_READER_SUMMARY: ReaderSummary = {
  exists: false,
  track1Unlocked: 0,
  track2Unlocked: 0,
  ricoShouldHave: "0",
  ricoSent: "0",
};

type ReaderFullSummaryTuple = readonly [
  bigint, // id
  `0x${string}`, // referrer
  bigint, // partnersCount
  number, // track1Unlocked
  number, // track2Unlocked
  bigint, // track1TotalEarnedUSD
  bigint, // track2TotalEarnedUSD
  bigint, // track1TotalCycles
  bigint, // track2TotalCycles
  bigint, // royaltyAvailableUSD
  bigint, // royaltyClaimedUSD
  bigint, // royaltyPercentOfPoolBps
  bigint, // ricoShouldHave
  bigint, // ricoSent
  bigint, // ricoPending
];

const hubContract = {
  address: BSC_RICO_MATRIX_V3_HUB_ADDRESS,
  abi: RICO_MATRIX_HUB_ABI,
  chainId: 56 as const,
};

// The entire cross-app read library and staking need off the Hub contract.
// Mirrors hooks/useQuantuMatrix.ts's proven two-step pattern: check
// existence via the cheap `readers()` read first, and only call the wider
// `getReaderFullSummary` once a reader is known to exist (avoids relying on
// unverified revert behavior for non-existent addresses).
export function useReaderSummary(address?: `0x${string}`) {
  const { data: readerData, isLoading: existsLoading } = useReadContract({
    ...hubContract,
    functionName: "readers",
    args: address ? [address] : undefined,
    query: { enabled: Boolean(address) },
  });

  const readerTuple = readerData as readonly [bigint, `0x${string}`, bigint] | undefined;
  const exists = Boolean(readerTuple && readerTuple[0] > BigInt(0));

  const { data, isLoading: summaryLoading, ...rest } = useReadContract({
    ...hubContract,
    functionName: "getReaderFullSummary",
    args: address ? [address] : undefined,
    query: { enabled: Boolean(address && exists) },
  });

  const raw = data as ReaderFullSummaryTuple | undefined;

  const summary: ReaderSummary = raw
    ? {
        exists: true,
        track1Unlocked: Number(raw[3]),
        track2Unlocked: Number(raw[4]),
        ricoShouldHave: raw[12].toString(),
        ricoSent: raw[13].toString(),
      }
    : { ...EMPTY_READER_SUMMARY, exists };

  // A disabled query (no address) never transitions out of TanStack Query's
  // 'pending' status, so isLoading would otherwise read true forever for a
  // disconnected visitor — there's nothing to load without an address.
  const isLoading = Boolean(address) && (existsLoading || summaryLoading);

  return { summary, isLoading, ...rest };
}
