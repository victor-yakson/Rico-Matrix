import { announceSale } from "./useGlobalSales";
import {
  useAccount,
  useReadContract,
  useReadContracts,
  useWriteContract,
  useWaitForTransactionReceipt,
  usePublicClient,
  useChainId,
  useSwitchChain,
} from "wagmi";
import { quantuMatrixContract } from "@rico-matrix/contracts";
import { useState, useCallback, useEffect, useMemo, useSyncExternalStore } from "react";
import { formatUnits, parseUnits } from "viem";
import type { ContractFunctionParameters } from "viem";
import { toast } from "sonner";
import { useLegacyStats, legacyPartners, legacyRicoWei } from "./useLegacyStats";
import {
  CONTRACT_ABI,
  LEGACY_V2_CONTRACT_ADDRESS,
  RICO_MIGRATOR_ABI,
  RICO_CHAIN_CONFIG,
  USDT_ABI,
  BSC_ROYALTY_VAULT_ADDRESS,
  getRicoChainConfig,
} from "@rico-matrix/contracts";
import {
  FRANCHISE_CHAIN_ID,
  FRANCHISE_HUB_ABI,
  FRANCHISE_ROOT_LICENSE_ADDRESS,
  FRANCHISE_DEFAULT_REFERRER_ADDRESS,
  FRANCHISE_RICO_TOKEN_ADDRESS,
  franchiseHubContract,
  franchiseLensContract,
  IS_FRANCHISE_LENS_SET,
  franchiseRoyaltyVaultContract,
  franchiseFarmingVaultContract,
} from "@rico-matrix/contracts";

const MIN_ROYALTY_USDT = 0.5;

// Royalty claims are switched off: every available-royalty balance reads 0
// and the three claim functions refuse to send a transaction. Flip to false
// to restore the on-chain values and claiming.
export const ROYALTY_CLAIMS_DISABLED = false;

// Registration (joining the library) and chapter upgrades are switched off in the app:
// the buttons are disabled and the purchase functions refuse to send a transaction.
// Wallets in REGISTRATION_UPGRADE_ALLOWLIST can still register and upgrade.
// Flip to false to reopen them for everyone. (The hub itself stays open on-chain.)
export const REGISTRATION_UPGRADE_DISABLED = false;
export const REGISTRATION_UPGRADE_ALLOWLIST = new Set<string>([
  "0xcbb42e6bb4f957aec621db1e1901a4a9d97cf676",
]);
export const isRegistrationUpgradeBlocked = (wallet?: string | null) =>
  REGISTRATION_UPGRADE_DISABLED &&
  !(wallet && REGISTRATION_UPGRADE_ALLOWLIST.has(wallet.toLowerCase()));

// Claiming RICO tokens is switched off everywhere: the dashboard claim and the
// rewards-page claim. Pending
// balances still display; only the claim transactions are blocked.
export const RICO_CLAIM_DISABLED = false;
export const RICO_CLAIM_DISABLED_MESSAGE =
  "RICO claims are temporarily disabled.";
export const REGISTRATION_UPGRADE_DISABLED_MESSAGE =
  "Registration and upgrades are temporarily disabled.";
const ROYALTY_CLAIMS_DISABLED_MESSAGE =
  "Royalty claims are temporarily disabled.";
const WRONG_CHAIN_MESSAGE =
  "Switch your wallet to BNB Smart Chain. Licenses and packages are only sold on BSC.";
const WALLET_CONFIRM_TIMEOUT_MS = 45000;

// Maps the franchise contracts' custom errors to messages for people.
const FRANCHISE_ERROR_MESSAGES: Array<[string, string]> = [
  ["LicenseAlreadyRegistered", "This wallet already holds a Computer License."],
  ["ReferrerLicenseNotRegistered", "The referrer does not hold a Computer License."],
  ["LicenseNotRegistered", "Register a Computer License before buying packages."],
  ["PaymentTokenNotSupported", "That payment token is not accepted."],
  ["ProtocolClosed", "Registration is paused by the operator."],
  ["ProtocolPaused", "Package sales are paused by the operator."],
  ["TierOutOfSequence", "Buy the next package tier in sequence first."],
  ["PackageAlreadyActive", "That package is already active on your license."],
  ["InvalidPackageTier", "Choose a valid continuous package range."],
  ["PackagePriceNotSet", "That package tier is not on sale yet."],
  ["SafeTransferFromFailed", "Payment failed. Check your balance and approval."],
  ["NoRoyaltyAvailable", "No royalty is available to claim."],
  ["InsufficientVaultLiquidity", "The royalty vault cannot cover this claim right now."],
  ["PayoutTokenNotAllowed", "That payout token is not enabled."],
  ["FarmingRewardsPaused", "RICO farming claims are paused by the operator."],
  ["NoRewardsAvailable", "No RICO is available to claim."],
  ["InsufficientRewardReserve", "The farming vault does not hold enough RICO yet."],
];

const franchiseErrorMessage = (error: any): string | null => {
  const detail = [
    error?.shortMessage,
    error?.cause?.data?.errorName,
    error?.cause?.shortMessage,
    error?.details,
    error?.message,
  ]
    .filter(Boolean)
    .join(" ");
  const match = FRANCHISE_ERROR_MESSAGES.find(([name]) => detail.includes(name));
  return match ? match[1] : null;
};
const PERMIT2_ADDRESS = "0x000000000022D473030F116dDEE9F6B43aC78BA3" as const;

const withWalletConfirmTimeout = async <T,>(request: Promise<T>): Promise<T> => {
  let timeoutId: ReturnType<typeof setTimeout> | undefined;

  try {
    return await Promise.race([
      request,
      new Promise<never>((_, reject) => {
        timeoutId = setTimeout(() => {
          reject(
            new Error(
              "Wallet confirmation did not open. Please reopen your wallet app and try again.",
            ),
          );
        }, WALLET_CONFIRM_TIMEOUT_MS);
      }),
    ]);
  } finally {
    if (timeoutId) {
      clearTimeout(timeoutId);
    }
  }
};

// Helper function to safely convert BigInt to string for serialization
const safeBigInt = (value: any): any => {
  if (typeof value === "bigint") {
    return value.toString();
  }
  if (Array.isArray(value)) {
    return value.map(safeBigInt);
  }
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, val]) => [key, safeBigInt(val)])
    );
  }
  return value;
};

// Helper function to convert values to numbers
const toNumber = (value: any, fallback = 0): number => {
  if (value === null || value === undefined) return fallback;
  if (typeof value === "number") return value;
  if (typeof value === "bigint") return Number(value);
  if (typeof value === "string") {
    const parsed = Number(value);
    return Number.isNaN(parsed) ? fallback : parsed;
  }
  return fallback;
};

const toBigIntValue = (value: any): bigint => {
  if (typeof value === "bigint") return value;
  if (typeof value === "number" && Number.isFinite(value)) {
    return BigInt(Math.trunc(value));
  }
  if (typeof value === "string" && value.trim()) {
    try {
      return BigInt(value);
    } catch {
      return BigInt(0);
    }
  }
  return BigInt(0);
};

/** Protocol wallets hidden from Top Earners: V3 root (#1457), V2 root (#1458), new root (#1). */
const HIDDEN_FROM_TOP_EARNERS = new Set([
  "0x88190d61cf527b228a05fbb00654cb1984052785",
  "0xf2a8728b61f7a924fe7c2a208dc94bccfc369cfc",
  "0x268e01c3e70aa43aea2b9879b6137ca9d5a63405",
]);

const ZERO_ADDRESS_RE = /^0x0{40}$/i;

/** v2.2 hub getTrack2Franchise -> (currentReferrer, firstLevel[], secondLevel[], closedPart, cycleCount). */
const fromTrack2Franchise = (r: any): Track2Data => ({
  currentReferrer: r?.[0] || "",
  firstLineReferrals: Array.isArray(r?.[1]) ? [...r[1]] : [],
  secondLineReferrals: Array.isArray(r?.[2]) ? [...r[2]] : [],
  blocked: false,
  reinvestCount: Number(r?.[4] ?? 0),
  closedPart: r?.[3] && !ZERO_ADDRESS_RE.test(r[3]) ? r[3] : "",
});

/** v2.2 hub getTrack1Tree -> (currentReferrer, referrals[], cycleCount). */
const fromTrack1Tree = (r: any) => ({
  currentReferrer: r?.[0] || "",
  referrals: Array.isArray(r?.[1]) ? ([...r[1]] as string[]) : [],
  blocked: false,
  reinvestCount: Number(r?.[2] ?? 0),
});

const toUsdtNumber = (value: any): number => {
  if (value === null || value === undefined) return 0;
  if (typeof value === "number") return value;
  if (typeof value === "bigint") {
    return parseFloat(formatUnits(value, 18));
  }
  const str = String(value);
  if (str.includes(".")) {
    const parsed = parseFloat(str);
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  try {
    return parseFloat(formatUnits(BigInt(str), 18));
  } catch {
    const parsed = parseFloat(str);
    return Number.isNaN(parsed) ? 0 : parsed;
  }
};

const formatUnitsSafe = (value: unknown, decimals = 18): string => {
  try {
    if (value === null || value === undefined || value === "") return "0";
    return formatUnits(BigInt(String(value)), decimals);
  } catch {
    return "0";
  }
};

// Track2 Data interface
interface Track2Data {
  currentReferrer: string;
  firstLineReferrals: string[];
  secondLineReferrals: string[];
  blocked: boolean;
  reinvestCount: number;
  closedPart: string;
}

// V2 to current account status interface
interface MigrationStatus {
  status: number; // 0 = Not found, 1 = V2 account pending dashboard access, 2 = Active
}

// V2 to current account data interface
interface MigrationData {
  status: number;
  v1RoyaltyPercent: number;
  legacyClaimable: string;
  v2Claimable: string;
  totalClaimable: string;
  shouldMigrate: boolean; // status === 1
  canClaimLegacy: boolean; // legacyClaimable > 0
  hasV1: boolean; // status === 1 || status === 2
}

interface UserData {
  exists: boolean;
  // From readerSummary
  readerId: string;
  referrer: string;
  partnersCount: string;
  track1TotalEarned: string;
  track2TotalEarned: string;
  track1TotalCycles: number;
  track2TotalCycles: number;
  track1Unlocked: number;
  track2Unlocked: number;
  royaltyAvailable: string;
  royaltiesClaimed: string;
  royaltyPercent: number;
  ricoShouldHave: string;
  ricoSent: string;
  ricoPending: string;
  // Migration data
  migrationStatus?: MigrationStatus;
  migrationData?: MigrationData;
  hubTrack1Unlocked?: number;
  hubTrack2Unlocked?: number;
  localTrack1Unlocked?: number;
  localTrack2Unlocked?: number;
}

type ChainActivity = {
  track1Unlocked: number;
  track2Unlocked: number;
};

export type MatrixAlertAction = "registration" | "chapter-upgrade" | "royalty-claim";

export const notifyTelegramContractAlert = async (
  action: MatrixAlertAction,
  txHash: `0x${string}`,
  chainId: number,
) => {
  try {
    const response = await fetch("/api/telegram/contract-alert", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        action,
        txHash,
        chainId,
      }),
    });

    if (!response.ok) {
      const payload = await response.json().catch(() => null);
      throw new Error(
        payload?.error || `Contract alert request failed (${response.status}).`,
      );
    }
  } catch (error) {
    console.error(`Failed to send ${action} Telegram alert:`, error);
  }
};

// Track levels bought in this session, shared by every useQuantuMatrix instance, so a purchase shows
// at once on the bought track only (and never on the other) while slower RPC nodes catch up.
// Keyed by lowercase address; entries are dropped once the chain reports the level.
type UnlockOverride = { t1: number; t2: number };
let unlockOverrides: Record<string, UnlockOverride> = {};
const unlockListeners = new Set<() => void>();
const setUnlockOverride = (addr: string, track: number, level: number) => {
  const key = addr.toLowerCase();
  const cur = unlockOverrides[key] ?? { t1: 0, t2: 0 };
  const next = track === 1 ? { ...cur, t1: Math.max(cur.t1, level) } : { ...cur, t2: Math.max(cur.t2, level) };
  unlockOverrides = { ...unlockOverrides, [key]: next };
  unlockListeners.forEach((l) => l());
};
const subscribeUnlockOverrides = (l: () => void) => {
  unlockListeners.add(l);
  return () => unlockListeners.delete(l);
};
const getUnlockOverrides = () => unlockOverrides;
const NO_UNLOCK_OVERRIDES: Record<string, UnlockOverride> = {};
const getServerUnlockOverrides = () => NO_UNLOCK_OVERRIDES;

export const useQuantuMatrix = () => {
  const { address, isConnected } = useAccount();
  // The franchise suite lives on BSC only, so reads always target chain 56
  // and writes switch the wallet there first. `walletChainId` is only used
  // to tell the user they are on the wrong network.
  const walletChainId = useChainId();
  const chainId = FRANCHISE_CHAIN_ID;
  const { writeContractAsync } = useWriteContract();
  const { switchChainAsync } = useSwitchChain();
  const publicClient = usePublicClient({ chainId: FRANCHISE_CHAIN_ID });
  const hubPublicClient = publicClient;
  const [loading, setLoading] = useState(false);
  const [dataRefreshing, setDataRefreshing] = useState(false);
  // The franchise farming vault pays this RICO (not the older RICO MATRIX token the staking app uses).
  const rewardTokenAddress = FRANCHISE_RICO_TOKEN_ADDRESS;
  const activeChain = useMemo(() => getRicoChainConfig(chainId), [chainId]);
  const isHubChain = walletChainId === FRANCHISE_CHAIN_ID;

  const ensureBsc = useCallback(async () => {
    if (walletChainId === FRANCHISE_CHAIN_ID) return;
    try {
      await switchChainAsync({ chainId: FRANCHISE_CHAIN_ID });
    } catch {
      throw new Error(WRONG_CHAIN_MESSAGE);
    }
  }, [switchChainAsync, walletChainId]);
  const [selectedPaymentTokenAddress, setSelectedPaymentTokenAddress] =
    useState<`0x${string}` | null>(null);
  // The v2.2 hub accepts USDT only (registerPaymentToken(USDT) at deploy) and the royalty vault
  // pays out in USDT only, so the franchise screens never offer another token.
  const franchisePaymentTokens = useMemo(
    () => activeChain.paymentTokens.filter((token) => token.symbol === "USDT"),
    [activeChain.paymentTokens],
  );
  const defaultPaymentToken = useMemo(
    () =>
      activeChain.paymentTokens.find(
        (token) =>
          token.address.toLowerCase() === activeChain.paymentToken.toLowerCase(),
      ) ||
      activeChain.paymentTokens.find((token) => token.symbol === "USDT") ||
      activeChain.paymentTokens[0],
    [activeChain],
  );
  const activePaymentToken = useMemo(
    () =>
      franchisePaymentTokens.find(
        (token) =>
          token.address.toLowerCase() ===
          selectedPaymentTokenAddress?.toLowerCase(),
      ) || defaultPaymentToken,
    [franchisePaymentTokens, defaultPaymentToken, selectedPaymentTokenAddress],
  );
  const royaltyPayoutTokens = useMemo(
    () => RICO_CHAIN_CONFIG[56].paymentTokens.filter((token) => token.symbol === "USDT"),
    [],
  );
  const [selectedRoyaltyPayoutTokenAddress, setSelectedRoyaltyPayoutTokenAddress] =
    useState<`0x${string}` | null>(null);
  const defaultRoyaltyPayoutToken = useMemo(
    () =>
      royaltyPayoutTokens.find((token) => token.symbol === "USDT") ||
      royaltyPayoutTokens[0],
    [royaltyPayoutTokens],
  );
  const activeRoyaltyPayoutToken = useMemo(
    () =>
      royaltyPayoutTokens.find(
        (token) =>
          token.address.toLowerCase() ===
          selectedRoyaltyPayoutTokenAddress?.toLowerCase(),
      ) || defaultRoyaltyPayoutToken,
    [royaltyPayoutTokens, defaultRoyaltyPayoutToken, selectedRoyaltyPayoutTokenAddress],
  );

  useEffect(() => {
    setSelectedPaymentTokenAddress(defaultPaymentToken.address);
  }, [defaultPaymentToken.address]);

  // Both names point at the franchise RoyaltyTradingHub; there is no spoke.
  const activeMatrixContract = franchiseHubContract;
  const hubMatrixContract = franchiseHubContract;
  const royaltyVaultContract = franchiseRoyaltyVaultContract;
  const activeMigratorContract = useMemo(
    () => ({
      address: activeChain.migrator,
      abi: RICO_MIGRATOR_ABI,
    }),
    [activeChain.migrator],
  );
  const activePaymentTokenContract = useMemo(
    () => ({
      address: activePaymentToken.address,
      abi: USDT_ABI,
      chainId: FRANCHISE_CHAIN_ID,
    }),
    [activePaymentToken.address],
  );
  const legacyV2Contract = useMemo(
    () => ({
      address: LEGACY_V2_CONTRACT_ADDRESS,
      abi: CONTRACT_ABI,
    }),
    [],
  );
  const [matrixCache, setMatrixCache] = useState<{
    track1: Record<string, Record<number, any>>;
    track2: Record<string, Record<number, Track2Data>>;
  }>({ track1: {}, track2: {} });
  // Spoke chains used to hold their own unlock state; the franchise hub is
  // the only source now, so the chain-local figures are always zero.
  const chainActivity: ChainActivity = { track1Unlocked: 0, track2Unlocked: 0 };

  // Canonical license existence comes from the franchise hub on BSC.
  const { data: userReader, refetch: refetchUserExists } = useReadContract({
    ...hubMatrixContract,
    functionName: "licenses",
    args: address ? [address] : undefined,
    query: {
      enabled: !!address,
    },
  });
  const userExists =
    toBigIntValue((userReader as any)?.id ?? (userReader as any)?.[0]) > BigInt(0);

  const legacyV2Configured = Boolean(LEGACY_V2_CONTRACT_ADDRESS);

  const { data: legacyV2UserExists, refetch: refetchLegacyV2UserExists } =
    useReadContract({
      ...legacyV2Contract,
      chainId: 56,
      functionName: "isReaderExists",
      args: address ? [address] : undefined,
      query: {
        enabled: Boolean(address && legacyV2Configured),
      },
    });

  const userContracts = (
    address && userExists && IS_FRANCHISE_LENS_SET
      ? [
          {
            // v2.2: summaries live on RoyaltyLens, which reads the hub and vaults.
            ...franchiseLensContract,
            functionName: "getLicenseFullSummary",
            args: [address],
          } as any,
        ]
      : []
  ) as readonly ContractFunctionParameters[];

  const migrationContracts = (
    address
      ? [
          ...(legacyV2Configured
            ? [
                {
                  ...legacyV2Contract,
                  chainId: 56,
                  functionName: "viewRoyaltyPercentV2",
                  args: [address],
                },
              ]
            : []),
          {
            ...activeMigratorContract,
            chainId: 56,
            functionName: "isMigrated",
            args: [address],
          } as any,
          {
            ...activeMigratorContract,
            chainId: 56,
            functionName: "v2ClaimableBalances",
            args: [address],
          } as any,
        ]
      : []
  ) as readonly ContractFunctionParameters[];

  const { data: userReads, refetch: refetchUserReads } = useReadContracts({
    contracts: userContracts,
    query: { enabled: Boolean(address && userExists) },
  });

  const userReadsList = (userReads as any[] | undefined) ?? [];
  const getUserResult = (index: number) => {
    const result = userReadsList[index]?.result;
    return result !== undefined ? safeBigInt(result) : result;
  };

  const readerSummary = getUserResult(0);
  const ricoExpected = "0";
  const ricoClaimed = "0";
  const ricoPendingFromUserReads = "0";
  const totalUnilevelEarned = "0";

  const { data: migrationReads, refetch: refetchMigrationReads } = useReadContracts({
    contracts: migrationContracts,
    query: { enabled: Boolean(address) },
  });

  const migrationReadsList = (migrationReads as any[] | undefined) ?? [];
  const getMigrationResult = (index: number) => {
    const result = migrationReadsList[index]?.result;
    return result !== undefined ? safeBigInt(result) : result;
  };

  const royaltyPercentV2 = legacyV2Configured ? getMigrationResult(0) : "0";
  const isMigratedOnV3 = Boolean(
    migrationReadsList[legacyV2Configured ? 1 : 0]?.result,
  );
  const v2ClaimableTuple = migrationReadsList[
    legacyV2Configured ? 2 : 1
  ]?.result as readonly [bigint, bigint, bigint] | undefined;
  const legacyClaimable = ROYALTY_CLAIMS_DISABLED
    ? "0"
    : (v2ClaimableTuple?.[0] ?? "0");
  const royaltyV2 = ROYALTY_CLAIMS_DISABLED
    ? "0"
    : (v2ClaimableTuple?.[1] ?? "0");
  // RICO pending in the franchise farming vault (getLicenseFullSummary).
  const ricoPending =
    (readerSummary as any)?.ricoPending ?? (readerSummary as any)?.[14] ?? "0";
  // Royalty pending in the franchise RoyaltyVault (from getLicenseFullSummary),
  // not the V2 legacy amount — claimRoyalty below checks this to gate the claim.
  const royaltyAvailable = ROYALTY_CLAIMS_DISABLED
    ? "0"
    : ((readerSummary as any)?.royaltyAvailableUSD ??
      (readerSummary as any)?.[9] ??
      "0");

  const refetchReaderTotals = () => refetchUserReads();
  const refetchReaderSummary = () => refetchUserReads();
  const refetchRicoFarming = () => refetchUserReads();
  const refetchRoyalty = () => refetchUserReads();
  const refetchRoyaltyPercent = () => refetchUserReads();
  const refetchMigrationAndRoyaltyUI = () => refetchMigrationReads();
  const refetchLegacyClaimable = () => refetchMigrationReads();
  const refetchRoyaltyV2 = () => refetchMigrationReads();
  const refetchRoyaltyPercentV2 = () => refetchMigrationReads();
  const refetchRicoPending = () => refetchMigrationReads();

  const migrationStatusData = userExists || isMigratedOnV3
    ? 2
    : legacyV2UserExists
      ? 1
      : 0;
  const refetchMigrationStatus = () => refetchMigrationReads();
  const migrationAndRoyaltyUI = [
    migrationStatusData,
    royaltyPercentV2 || 0,
    legacyClaimable || 0,
    royaltyV2 || 0,
    toBigIntValue(legacyClaimable) + toBigIntValue(royaltyV2),
  ];

  const preRegistrationContracts = (
    address
      ? [
          ...Array.from({ length: 12 }, (_, index) => ({
            ...activeMatrixContract,
            functionName: "packagePrice",
            args: [index + 1],
          })),
          {
            ...activeMatrixContract,
            functionName: "isSupportedPaymentToken",
            args: [activePaymentToken.address],
          },
        ]
      : []
  ) as readonly ContractFunctionParameters[];

  const { data: preRegistrationReads, refetch: refetchPreRegistrationReads } =
    useReadContracts({
      contracts: preRegistrationContracts,
      query: { enabled: Boolean(address) },
    });

  const preRegistrationList =
    (preRegistrationReads as any[] | undefined) ?? [];
  const preRegistrationChapterPrices = preRegistrationList
    .slice(0, 12)
    .map((item) => item?.result);
  const selectedPaymentTokenSupported = preRegistrationList[12]?.result !== false;

  const globalContracts = [
    {
      ...hubMatrixContract,
      functionName: "lastLicenseId",
    } as any,
    {
      ...hubMatrixContract,
      functionName: "getTopEarners",
    } as any,
    {
      ...hubMatrixContract,
      functionName: "getTopAffiliates",
    } as any,
  ] as readonly ContractFunctionParameters[];

  const { data: globalReads, refetch: refetchGlobalReads } = useReadContracts({
    contracts: globalContracts,
    query: { enabled: Boolean(userExists) },
  });

  const globalReadsList = (globalReads as any[] | undefined) ?? [];
  const getGlobalResult = (index: number) => {
    const result = globalReadsList[index]?.result;
    return result !== undefined ? safeBigInt(result) : result;
  };

  const globalStats = globalReadsList[0]?.result;
  const globalSummary = globalReadsList[0]?.result;
  const globalRicoFarming = undefined;
  // License #1 is the root, registered at deploy; everyone after it counts.
  const rawLastReaderId = toBigIntValue(getGlobalResult(0));
  const totalReaders =
    rawLastReaderId > BigInt(1) ? (rawLastReaderId - BigInt(1)).toString() : "0";
  const topEarnersRaw = globalReadsList[1]?.result as
    | readonly [readonly string[], readonly bigint[]]
    | undefined;
  const topReferrersRaw = globalReadsList[2]?.result as
    | readonly [readonly string[], readonly bigint[]]
    | undefined;
  // Protocol-owned root wallets are not real earners; keep them off the leaderboard.
  const topEarners = topEarnersRaw
    ? (() => {
        const keep = topEarnersRaw[0]
          .map((addr, i) => ({ addr, amount: topEarnersRaw[1][i] }))
          .filter(({ addr }) => !HIDDEN_FROM_TOP_EARNERS.has(addr.toLowerCase()));
        return [keep.map(({ addr }) => addr), keep.map(({ amount }) => amount.toString())];
      })()
    : undefined;
  // Top referrers rank on the same combined count users see on their profile: the on-chain count
  // plus the legacy counter offset. Candidates are the on-chain top 8 plus the legacy leaders.
  const legacyStats = useLegacyStats();
  const referrerCandidates = useMemo(() => {
    const seen = new Set<string>();
    const list: `0x${string}`[] = [];
    for (const a of [...(topReferrersRaw?.[0] ?? []), ...legacyStats.leaders]) {
      const k = a.toLowerCase();
      if (/^0x0{40}$/.test(k) || seen.has(k) || HIDDEN_FROM_TOP_EARNERS.has(k)) continue;
      seen.add(k);
      list.push(a as `0x${string}`);
    }
    return list;
  }, [topReferrersRaw, legacyStats.leaders]);
  const { data: referrerCountReads } = useReadContracts({
    contracts: referrerCandidates.map((a) => ({
      ...franchiseHubContract,
      functionName: "licenses",
      args: [a],
    })) as readonly ContractFunctionParameters[],
    query: { enabled: referrerCandidates.length > 0, refetchInterval: 60_000 },
  });
  const topReferrers = useMemo(() => {
    if (!topReferrersRaw && referrerCandidates.length === 0) return undefined;
    const ranked = referrerCandidates
      .map((addr, i) => {
        const lic = referrerCountReads?.[i]?.result as readonly [bigint, string, bigint] | undefined;
        const onChain =
          lic?.[2] ??
          (() => {
            const j = topReferrersRaw?.[0].findIndex((x) => x.toLowerCase() === addr.toLowerCase()) ?? -1;
            return j >= 0 ? BigInt(topReferrersRaw![1][j]) : BigInt(0);
          })();
        return { addr, count: onChain + BigInt(legacyPartners(legacyStats, addr)) };
      })
      .filter((r) => r.count > BigInt(0))
      .sort((a, b) => (b.count > a.count ? 1 : b.count < a.count ? -1 : 0))
      .slice(0, 8);
    return [ranked.map((r) => r.addr as string), ranked.map((r) => r.count.toString())];
  }, [topReferrersRaw, referrerCandidates, referrerCountReads, legacyStats]);

  const usdtAddress = activePaymentToken.address;

  // Memoized on the joined values so consumers (ChapterGrid's quote effect, the purchase callbacks)
  // get a stable array; a fresh array every render made ChapterGrid's effect loop forever.
  const chapterPricesKey = Array.isArray(preRegistrationChapterPrices)
    ? (preRegistrationChapterPrices as readonly unknown[]).map((p) => (p == null ? "0" : String(p))).join(",")
    : "";
  const chapterPrices = useMemo(
    () => (chapterPricesKey ? chapterPricesKey.split(",") : undefined),
    [chapterPricesKey],
  );

  const refetchGlobalStats = () => refetchGlobalReads();
  const refetchGlobalSummary = () => refetchGlobalReads();
  const refetchGlobalRicoFarming = () => refetchGlobalReads();
  const refetchTotalReaders = () => refetchGlobalReads();
  const refetchTopEarners = () => refetchGlobalReads();
  const refetchTopReferrers = () => refetchGlobalReads();
  const refetchChapterPrices = () => refetchPreRegistrationReads();

  const walletContracts = (
    address
      ? [
          {
            ...activePaymentTokenContract,
            functionName: "allowance",
            args: [address, activeMatrixContract.address],
          },
          {
            ...activePaymentTokenContract,
            functionName: "allowance",
            args: [address, PERMIT2_ADDRESS],
          },
          {
            ...activePaymentTokenContract,
            functionName: "balanceOf",
            args: [address],
          },
        ]
      : []
  ) as readonly ContractFunctionParameters[];

  const { data: walletReads, refetch: refetchWalletReads } = useReadContracts({
    contracts: walletContracts,
    query: { enabled: Boolean(address) },
  });

  const walletReadsList = (walletReads as any[] | undefined) ?? [];
  const usdtAllowance = walletReadsList[0]?.result;
  const permit2Allowance = walletReadsList[1]?.result;
  const usdtBalance = walletReadsList[2]?.result;

  const refetchUsdtAllowance = () => refetchWalletReads();
  const refetchUsdtBalance = () => refetchWalletReads();

  // Calculate join cost
  const joinCost =
    chapterPrices && Array.isArray(chapterPrices) && chapterPrices.length > 0
      ? (
          parseFloat(formatUnitsSafe(chapterPrices[0])) * 2
        ).toString()
      : "0";

  // Process Track2 data
  const processTrack2Data = (data: any): Track2Data => {
    if (data && Array.isArray(data) && data.length >= 6) {
      return {
        currentReferrer: data[0] || "",
        firstLineReferrals: Array.isArray(data[1]) ? data[1] : [],
        secondLineReferrals: Array.isArray(data[2]) ? data[2] : [],
        blocked: Boolean(data[3]),
        reinvestCount: toNumber(data[4], 0),
        closedPart: data[5] || "",
      };
    }

    return {
      currentReferrer: "",
      firstLineReferrals: [],
      secondLineReferrals: [],
      blocked: false,
      reinvestCount: 0,
      closedPart: "",
    };
  };

  // Process migration status
  const processMigrationStatus = (data: any): MigrationStatus => {
    if (data !== undefined && data !== null) {
      const status = toNumber(data, 0);
      return { status };
    }
    return { status: 0 };
  };

  // Process migration and royalty UI data
  const processMigrationAndRoyaltyUI = (data: any) => {
    if (data && Array.isArray(data) && data.length >= 5) {
      const [
        status,
        v1RoyaltyPercent,
        legacyClaimable,
        v2Claimable,
        totalClaimable,
      ] = data;
      return {
        status: toNumber(status, 0),
        v1RoyaltyPercent: toNumber(v1RoyaltyPercent, 0),
        legacyClaimable: formatUnitsSafe(legacyClaimable),
        v2Claimable: formatUnitsSafe(v2Claimable),
        totalClaimable: formatUnitsSafe(totalClaimable),
      };
    }
    return {
      status: 0,
      v1RoyaltyPercent: 0,
      legacyClaimable: "0",
      v2Claimable: "0",
      totalClaimable: "0",
    };
  };

  // Process migration data
  const processMigrationData = (data: any): MigrationData => {
    const migrationUI = processMigrationAndRoyaltyUI(data);

    return {
      ...migrationUI,
      shouldMigrate: migrationUI.status === 1,
      canClaimLegacy: parseFloat(migrationUI.legacyClaimable) > 0,
      hasV1: migrationUI.status === 1 || migrationUI.status === 2,
    };
  };

  // Bulk fetch all Track2 chapters
  const fetchAllTrack2Chapters = useCallback(
    async (
      userAddress: string,
      maxChapters: number
    ): Promise<Record<number, Track2Data>> => {
      const readerClient = hubPublicClient || publicClient;
      if (!readerClient || !userAddress || maxChapters <= 0) {
        return {};
      }

      try {
        // Create cache key
        const cacheKey = `${userAddress}-${maxChapters}`;

        // Check cache first
        if (matrixCache.track2[cacheKey]) {
          return matrixCache.track2[cacheKey];
        }

        // Create array of chapter numbers to fetch
        const chapters = Array.from({ length: maxChapters }, (_, i) => i + 1);

        // Batch size - adjust based on your RPC limits
        const BATCH_SIZE = 5;
        const results: Record<number, Track2Data> = {};

        // Process in batches
        for (let i = 0; i < chapters.length; i += BATCH_SIZE) {
          const batch = chapters.slice(i, i + BATCH_SIZE);

          // Create promises for this batch
          const batchPromises = batch.map((chapter) =>
            readerClient
              .readContract({
                ...hubMatrixContract,
                functionName: "getTrack2Franchise",
                args: [userAddress as `0x${string}`, chapter],
              })
              .catch((error) => {
                console.error(`Error fetching chapter ${chapter}:`, error);
                return null;
              })
          );

          // Wait for batch to complete
          const batchResults = await Promise.all(batchPromises);

          // Process batch results
          batchResults.forEach((result, batchIndex) => {
            const chapter = batch[batchIndex];
            if (result) {
              results[chapter] = fromTrack2Franchise(result);
            } else {
              results[chapter] = {
                currentReferrer: "",
                firstLineReferrals: [],
                secondLineReferrals: [],
                blocked: false,
                reinvestCount: 0,
                closedPart: "",
              };
            }
          });

          // Small delay between batches to avoid rate limiting
          if (i + BATCH_SIZE < chapters.length) {
            await new Promise((resolve) => setTimeout(resolve, 50));
          }
        }

        // Update cache
        setMatrixCache((prev) => ({
          ...prev,
          track2: {
            ...prev.track2,
            [cacheKey]: results,
          },
        }));

        return results;
      } catch (error) {
        console.error("Error fetching all Track2 chapters:", error);
        throw error;
      }
    },
    [hubMatrixContract, hubPublicClient, publicClient, matrixCache.track2]
  );

  // Single chapter fetch
  const fetchTrack2Matrix = useCallback(
    async (userAddress: string, chapter: number): Promise<Track2Data> => {
      const readerClient = hubPublicClient || publicClient;
      if (!readerClient || !userAddress) {
        return {
          currentReferrer: "",
          firstLineReferrals: [],
          secondLineReferrals: [],
          blocked: false,
          reinvestCount: 0,
          closedPart: "",
        };
      }

      try {
        const data = await readerClient.readContract({
          ...hubMatrixContract,
          functionName: "getTrack2Franchise",
          args: [userAddress as `0x${string}`, chapter],
        });
        return fromTrack2Franchise(data);
      } catch (error) {
        console.error(`Error fetching Track2 chapter ${chapter}:`, error);
        return {
          currentReferrer: "",
          firstLineReferrals: [],
          secondLineReferrals: [],
          blocked: false,
          reinvestCount: 0,
          closedPart: "",
        };
      }
    },
    [hubMatrixContract, hubPublicClient, publicClient]
  );

  // Track1 matrix functions
  const fetchTrack1Matrix = useCallback(
    async (userAddress: string, chapter: number) => {
      const readerClient = hubPublicClient || publicClient;
      if (!readerClient || !userAddress) {
        return {
          currentReferrer: "",
          referrals: [],
          blocked: false,
          reinvestCount: 0,
        };
      }

      try {
        const data = (await readerClient.readContract({
          ...hubMatrixContract,
          functionName: "getTrack1Tree",
          args: [userAddress as `0x${string}`, chapter],
        })) as any;

        if (data && Array.isArray(data) && data.length >= 3) {
          return fromTrack1Tree(data);
        }

        return {
          currentReferrer: "",
          referrals: [],
          blocked: false,
          reinvestCount: 0,
        };
      } catch (error) {
        console.error("Error fetching Track1 matrix:", error);
        return {
          currentReferrer: "",
          referrals: [],
          blocked: false,
          reinvestCount: 0,
        };
      }
    },
    [hubMatrixContract, hubPublicClient, publicClient]
  );

  // Bulk fetch Track1 chapters
  const fetchAllTrack1Chapters = useCallback(
    async (
      userAddress: string,
      maxChapters: number
    ): Promise<Record<number, any>> => {
      const readerClient = hubPublicClient || publicClient;
      if (!readerClient || !userAddress || maxChapters <= 0) {
        return {};
      }

      try {
        const cacheKey = `${userAddress}-${maxChapters}`;

        if (matrixCache.track1[cacheKey]) {
          return matrixCache.track1[cacheKey];
        }

        const chapters = Array.from({ length: maxChapters }, (_, i) => i + 1);
        const BATCH_SIZE = 5;
        const results: Record<number, any> = {};

        for (let i = 0; i < chapters.length; i += BATCH_SIZE) {
          const batch = chapters.slice(i, i + BATCH_SIZE);

          const batchPromises = batch.map((chapter) =>
            readerClient
              .readContract({
                ...hubMatrixContract,
                functionName: "getTrack1Tree",
                args: [userAddress as `0x${string}`, chapter],
              })
              .catch((error) => {
                console.error(
                  `Error fetching Track1 chapter ${chapter}:`,
                  error
                );
                return null;
              })
          );

          const batchResults = await Promise.all(batchPromises);

          for (let batchIndex = 0; batchIndex < batchResults.length; batchIndex += 1) {
            const result = batchResults[batchIndex];
            const chapter = batch[batchIndex];
            if (result && Array.isArray(result) && result.length >= 3) {
              results[chapter] = fromTrack1Tree(result);
            } else {
              results[chapter] = {
                currentReferrer: "",
                referrals: [],
                blocked: false,
                reinvestCount: 0,
              };
            }
          }

          if (i + BATCH_SIZE < chapters.length) {
            await new Promise((resolve) => setTimeout(resolve, 50));
          }
        }

        setMatrixCache((prev) => ({
          ...prev,
          track1: {
            ...prev.track1,
            [cacheKey]: results,
          },
        }));

        return results;
      } catch (error) {
        console.error("Error fetching all Track1 chapters:", error);
        throw error;
      }
    },
    [hubMatrixContract, hubPublicClient, publicClient, matrixCache.track1]
  );

  // Find free Track1 referrer
  const findFreeTrack1Referrer = useCallback(
    async (userAddress: string, chapter: number): Promise<string> => {
      const toastId = "find-free-track1-referrer";

      try {
        if (!isHubChain) {
          return userAddress;
        }
        if (!publicClient) {
          throw new Error("Wallet client not available");
        }
        return userAddress;
      } catch (error: any) {
        console.error("Error finding free Track1 referrer:", error);
        toast.error("Failed to find referrer", {
          id: toastId,
          description: error.message,
        });
        throw error;
      }
    },
    [isHubChain, publicClient]
  );

  // Find free Track2 referrer
  const findFreeTrack2Referrer = useCallback(
    async (userAddress: string, chapter: number): Promise<string> => {
      const toastId = "find-free-track2-referrer";

      try {
        if (!isHubChain) {
          return userAddress;
        }
        if (!publicClient) {
          throw new Error("Wallet client not available");
        }
        return userAddress;
      } catch (error: any) {
        console.error("Error finding free Track2 referrer:", error);
        toast.error("Failed to find referrer", {
          id: toastId,
          description: error.message,
        });
        throw error;
      }
    },
    [isHubChain, publicClient]
  );

  // Clear matrix cache for a user
  const clearMatrixCache = useCallback((userAddress: string) => {
    setMatrixCache((prev) => {
      const newCache = { ...prev };
      Object.keys(newCache.track1).forEach((key) => {
        if (key.startsWith(userAddress)) {
          delete newCache.track1[key];
        }
      });
      Object.keys(newCache.track2).forEach((key) => {
        if (key.startsWith(userAddress)) {
          delete newCache.track2[key];
        }
      });
      return newCache;
    });
  }, []);

  // Clear all cache
  const clearAllCache = useCallback(() => {
    setMatrixCache({ track1: {}, track2: {} });
  }, []);

  // Parse user data from multiple sources
  const parseUserDataFromMultipleSources = () => {
    if (!userExists) {
      return {
        exists: false,
        readerId: "0",
        referrer: address || "",
        partnersCount: "0",
        track1TotalEarned: "0",
        track2TotalEarned: "0",
        track1TotalCycles: 0,
        track2TotalCycles: 0,
        track1Unlocked: 0,
        track2Unlocked: 0,
        royaltyAvailable: "0",
        royaltiesClaimed: "0",
        royaltyPercent: 0,
        ricoShouldHave: "0",
        ricoSent: "0",
        ricoPending: "0",
        hubTrack1Unlocked: 0,
        hubTrack2Unlocked: 0,
        localTrack1Unlocked: 0,
        localTrack2Unlocked: 0,
      };
    }

    // Get migration and royalty UI data first
    const migrationUI = processMigrationAndRoyaltyUI(migrationAndRoyaltyUI);

    // Use readerSummary as primary source
    if (readerSummary) {
      const reader = readerSummary as any;
      const readerId = reader.id ?? reader[0] ?? "0";
      const readerReferrer = reader.referrer ?? reader[1] ?? address ?? "";
      const partnersCount = reader.partnersCount ?? reader[2] ?? "0";
      const hubTrack1Unlocked = toNumber(
        reader.track1Unlocked ?? reader[3],
        0,
      );
      const hubTrack2Unlocked = toNumber(
        reader.track2Unlocked ?? reader[4],
        0,
      );
      const track1Unlocked = isHubChain
        ? hubTrack1Unlocked
        : Math.max(hubTrack1Unlocked, chainActivity.track1Unlocked);
      const track2Unlocked = isHubChain
        ? hubTrack2Unlocked
        : Math.max(hubTrack2Unlocked, chainActivity.track2Unlocked);
      const royaltyClaimed = reader.royaltyClaimedUSD ?? reader[10] ?? "0";
      const royaltyPercentBps =
        reader.royaltyPercentOfPoolBps ?? reader[11] ?? "0";
      const shouldHave = reader.ricoShouldHave ?? reader[12] ?? "0";
      const sent = reader.ricoSent ?? reader[13] ?? "0";
      const pending = reader.ricoPending ?? reader[14] ?? "0";

      return {
        exists: true,
        readerId: readerId?.toString() || "0",
        referrer: readerReferrer,
        partnersCount: partnersCount?.toString() || "0",
        track1TotalEarned: formatUnitsSafe(
          reader.track1TotalEarnedUSD ?? reader[5],
        ),
        track2TotalEarned: formatUnitsSafe(
          reader.track2TotalEarnedUSD ?? reader[6],
        ),
        track1TotalCycles: toNumber(reader.track1TotalCycles ?? reader[7], 0),
        track2TotalCycles: toNumber(reader.track2TotalCycles ?? reader[8], 0),
        track1Unlocked,
        track2Unlocked,
        royaltyAvailable: ROYALTY_CLAIMS_DISABLED
          ? "0"
          : formatUnitsSafe(reader.royaltyAvailableUSD ?? reader[9]),
        royaltiesClaimed: formatUnitsSafe(royaltyClaimed),
        royaltyPercent: Math.round(toNumber(royaltyPercentBps, 0) / 100),
        ricoShouldHave: formatUnitsSafe(shouldHave),
        ricoSent: formatUnitsSafe(sent),
        ricoPending: formatUnitsSafe(pending),
        hubTrack1Unlocked,
        hubTrack2Unlocked,
        localTrack1Unlocked: chainActivity.track1Unlocked,
        localTrack2Unlocked: chainActivity.track2Unlocked,
      };
    }

    // Fallback to individual data sources
    return {
      exists: true,
      readerId: "0",
      referrer: address || "",
      partnersCount: "0",
      track1TotalEarned: "0",
      track2TotalEarned: "0",
      track1TotalCycles: 0,
      track2TotalCycles: 0,
      track1Unlocked: Math.max(chainActivity.track1Unlocked, 1),
      track2Unlocked: Math.max(chainActivity.track2Unlocked, 1),
      royaltyAvailable: isHubChain ? migrationUI.totalClaimable : "0",
      royaltiesClaimed: "0",
      royaltyPercent: 0,
      ricoShouldHave: "0",
      ricoSent: "0",
      ricoPending: "0",
      hubTrack1Unlocked: 0,
      hubTrack2Unlocked: 0,
      localTrack1Unlocked: chainActivity.track1Unlocked,
      localTrack2Unlocked: chainActivity.track2Unlocked,
    };
  };

  // Refetch all user data
  const refetchUserData = useCallback(async (options?: { showToast?: boolean; showSpinner?: boolean }) => {
    const showToast = options?.showToast ?? false;
    const showSpinner = options?.showSpinner ?? true;
    if (showSpinner) {
      setDataRefreshing(true);
    }

    try {
      // Call the underlying (stable) wagmi refetches directly: the per-field aliases above are
      // recreated every render, and depending on them made this callback change every render,
      // which looped the profile page's refetch effect.
      const refetches: Promise<unknown>[] = [
        refetchUserExists(),
        refetchLegacyV2UserExists(),
        refetchWalletReads(),
        refetchMigrationReads(),
      ];

      if (userExists) {
        refetches.push(refetchUserReads());
      }

      if (address) {
        clearMatrixCache(address);
      }

      await Promise.all(refetches);

      if (showToast) {
        toast.success("User data refreshed!", {
          duration: 2000,
        });
      }
    } finally {
      if (showSpinner) {
        setDataRefreshing(false);
      }
    }
  }, [
    refetchUserExists,
    refetchLegacyV2UserExists,
    refetchWalletReads,
    refetchMigrationReads,
    refetchUserReads,
    userExists,
    address,
    clearMatrixCache,
  ]);

  // Refetch all global data
  const refetchAllData = useCallback(async (options?: { showToast?: boolean; showSpinner?: boolean }) => {
    const showToast = options?.showToast ?? false;
    const showSpinner = options?.showSpinner ?? true;
    if (showSpinner) {
      setDataRefreshing(true);
    }

    // Purchases end with a full refresh; let the global sales counter re-read too.
    announceSale();
    try {
      await Promise.all([
        refetchUserData({ showToast: false, showSpinner: false }),
        refetchGlobalStats(),
        refetchGlobalSummary(),
        refetchGlobalRicoFarming(),
        refetchTopEarners(),
        refetchTopReferrers(),
        refetchChapterPrices(),
      ]);

      if (showToast) {
        toast.success("All data refreshed!", {
          duration: 2000,
        });
      }
    } finally {
      if (showSpinner) {
        setDataRefreshing(false);
      }
    }
  }, [
    refetchUserData,
    refetchGlobalStats,
    refetchGlobalSummary,
    refetchGlobalRicoFarming,
    refetchTopEarners,
    refetchTopReferrers,
    refetchChapterPrices,
  ]);

  // Approve USDT function
  const approveUsdt = useCallback(
    async (amount: string) => {
      const toastId = "approve-usdt";

      try {
        setLoading(true);

        if (!publicClient) {
          throw new Error(
            "Wallet client not available. Please connect your wallet."
          );
        }

        await ensureBsc();

        // Approve exactly what this action costs, never a blanket allowance.
        const approvalAmount = amount;
        if (!(parseFloat(approvalAmount) > 0)) {
          throw new Error("Nothing to approve: the cost is not loaded yet.");
        }
        const amountInWei = parseUnits(
          approvalAmount,
          activePaymentToken.decimals,
        );

        toast.info(`Approve ${activePaymentToken.symbol}`, {
          id: toastId,
          description: `Please approve ${approvalAmount} ${activePaymentToken.symbol} in your wallet...`,
          duration: 10000,
        });

        const hash = await writeContractAsync({
          ...activePaymentTokenContract,
          functionName: "approve",
          args: [activeMatrixContract.address, amountInWei],
        });

        toast.loading("Transaction Submitted", {
          id: toastId,
          description: `Waiting for confirmation...\nHash: ${hash.slice(
            0,
            10
          )}...${hash.slice(-8)}`,
        });

        // Wait for transaction confirmation
        const receipt = await publicClient.waitForTransactionReceipt({
          hash,
          confirmations: 1,
        });

        if (receipt.status === "success") {
          toast.success("Approval Successful!", {
            id: toastId,
            description: `${approvalAmount} ${activePaymentToken.symbol} approved successfully.`,
            duration: 5000,
          });

          // Refresh user data after successful approval
          setTimeout(() => {
            refetchAllData();
          }, 2000);
        } else {
          throw new Error("Transaction failed on-chain");
        }

        return hash;
      } catch (error: any) {
        console.error("Error approving USDT:", error);

        let errorMessage = `Failed to approve ${activePaymentToken.symbol}`;
        if (error?.message?.includes("rejected") || error?.code === 4001) {
          errorMessage = "Transaction was rejected in your wallet";
        } else if (error?.message?.includes("insufficient")) {
          errorMessage = `Insufficient ${activePaymentToken.symbol} balance`;
        } else if (error?.message?.includes("User denied")) {
          errorMessage = "User denied transaction signature";
        } else if (error?.message?.includes("on-chain")) {
          errorMessage = "Transaction failed on-chain";
        } else if (error?.message?.includes("Wallet client not available")) {
          errorMessage =
            "Wallet not connected. Please connect your wallet first.";
        } else if (error?.message === WRONG_CHAIN_MESSAGE) {
          errorMessage = WRONG_CHAIN_MESSAGE;
        }

        toast.error("Approval Failed", {
          id: toastId,
          description: errorMessage,
          duration: 7000,
        });

        throw error;
      } finally {
        setLoading(false);
      }
    },
    [
      activeChain.id,
      activeMatrixContract,
      activePaymentToken.address,
      activePaymentToken.symbol,
      ensureBsc,
      publicClient,
      refetchAllData,
      writeContractAsync,
    ]
  );

  // Register a Computer License (unlocks package 1 on both tracks)
  const joinLibrary = useCallback(
    async (referrer: string) => {
      const toastId = "join-library";

      try {
        if (isRegistrationUpgradeBlocked(address)) {
          throw new Error(REGISTRATION_UPGRADE_DISABLED_MESSAGE);
        }
        setLoading(true);

        if (!publicClient) {
          throw new Error(
            "Wallet client not available. Please connect your wallet."
          );
        }

        await ensureBsc();

        if (selectedPaymentTokenSupported === false) {
          throw new Error(
            `${activePaymentToken.symbol} is not accepted for registration.`
          );
        }

        // The hub reverts unless the referrer holds a license (and isn't the buyer). Use the
        // given referrer if valid, else the default referrer, else the root license.
        const holdsLicense = async (candidate: string) => {
          if (!/^0x[0-9a-fA-F]{40}$/.test(candidate)) return false;
          if (address && candidate.toLowerCase() === address.toLowerCase()) return false;
          const [candidateId] = (await publicClient.readContract({
            ...activeMatrixContract,
            functionName: "licenses",
            args: [candidate as `0x${string}`],
          })) as readonly [bigint, `0x${string}`, bigint];
          return candidateId > BigInt(0);
        };
        let referrerLicense: `0x${string}` = FRANCHISE_ROOT_LICENSE_ADDRESS;
        if (await holdsLicense(referrer)) {
          referrerLicense = referrer as `0x${string}`;
        } else if (await holdsLicense(FRANCHISE_DEFAULT_REFERRER_ADDRESS)) {
          referrerLicense = FRANCHISE_DEFAULT_REFERRER_ADDRESS;
        }

        // Price cap: the registration cost shown to the user (tier-1 price on both tracks). If the
        // owner changes prices before this confirms, the hub reverts instead of charging more.
        const tier1Price =
          chapterPrices?.[0] && chapterPrices[0] !== "0"
            ? BigInt(chapterPrices[0])
            : ((await publicClient.readContract({
                ...activeMatrixContract,
                functionName: "packagePrice",
                args: [1],
              })) as bigint);
        const maxRegistrationUsd = tier1Price * BigInt(2);

        toast.info("Registering your Computer License...", {
          id: toastId,
          description: "Please confirm the transaction in your wallet.",
          duration: 10000,
        });

        const hash = await withWalletConfirmTimeout(
          writeContractAsync({
            ...activeMatrixContract,
            functionName: "registerComputerLicense",
            args: [referrerLicense, activePaymentToken.address, maxRegistrationUsd],
          }),
        );

        toast.loading("Registration Submitted!", {
          id: toastId,
          description: `Transaction: ${hash.slice(0, 10)}...${hash.slice(-8)}`,
        });

        const receipt = await publicClient.waitForTransactionReceipt({
          hash,
          confirmations: 1,
        });

        if (receipt.status === "success") {
          toast.success("Registration Successful!", {
            id: toastId,
            description:
              "Your Computer License is active and Package 1 is unlocked on both tracks.",
            duration: 5000,
          });

          void notifyTelegramContractAlert("registration", hash, activeChain.id);

          setTimeout(() => {
            refetchAllData();
          }, 2000);
        } else {
          throw new Error("Transaction failed on-chain");
        }

        return hash;
      } catch (error: any) {
        console.error("Error registering license:", error);

        let errorMessage =
          franchiseErrorMessage(error) || "Failed to register your license";
        if (error?.message?.includes("rejected") || error?.code === 4001) {
          errorMessage = "Transaction was rejected in your wallet";
        } else if (error?.message === WRONG_CHAIN_MESSAGE) {
          errorMessage = WRONG_CHAIN_MESSAGE;
        } else if (error?.message?.includes(REGISTRATION_UPGRADE_DISABLED_MESSAGE)) {
          errorMessage = REGISTRATION_UPGRADE_DISABLED_MESSAGE;
        } else if (error?.message?.includes("not accepted")) {
          errorMessage = error.message;
        } else if (error?.message?.includes("on-chain")) {
          errorMessage = "Transaction failed on-chain";
        } else if (error?.message?.includes("Wallet client not available")) {
          errorMessage =
            "Wallet not connected. Please connect your wallet first.";
        }

        toast.error("Registration Failed", {
          id: toastId,
          description: errorMessage,
          duration: 7000,
        });

        throw error;
      } finally {
        setLoading(false);
      }
    },
    [
      address,
      chapterPrices,
      activeChain.id,
      activeMatrixContract,
      activePaymentToken.address,
      activePaymentToken.symbol,
      ensureBsc,
      publicClient,
      refetchAllData,
      selectedPaymentTokenSupported,
      writeContractAsync,
    ]
  );

  // Buy a continuous range of software packages on one track. The single
  // package purchase is the same call with start === end.
  const buyChapterBatch = useCallback(
    async (
      track: number,
      startChapter: number,
      endChapter: number,
      _broadcastAcrossChains = false,
    ) => {
      const toastId = "buy-chapter-batch";

      try {
        if (isRegistrationUpgradeBlocked(address)) {
          throw new Error(REGISTRATION_UPGRADE_DISABLED_MESSAGE);
        }
        setLoading(true);

        if (!publicClient) {
          throw new Error(
            "Wallet client not available. Please connect your wallet."
          );
        }
        if (!address) {
          throw new Error("Wallet address not available. Please reconnect your wallet.");
        }
        if (endChapter < startChapter) {
          throw new Error("Invalid package range");
        }

        await ensureBsc();

        const trackName = track === 1 ? "Track 1 (X3)" : "Track 2 (X6)";
        const rangeLabel =
          startChapter === endChapter
            ? `Package ${startChapter}`
            : `Packages ${startChapter}-${endChapter}`;

        toast.info("Purchasing Software Packages...", {
          id: toastId,
          description: `Buying ${rangeLabel} of ${trackName}. Please confirm in your wallet.`,
          duration: 10000,
        });

        // Price cap: the total shown for this range. If prices change before this confirms, the hub
        // reverts instead of charging more.
        let maxTotalUsd = BigInt(0);
        for (let tier = startChapter; tier <= endChapter; tier += 1) {
          const cached = chapterPrices?.[tier - 1];
          maxTotalUsd +=
            cached && cached !== "0"
              ? BigInt(cached)
              : ((await publicClient.readContract({
                  ...activeMatrixContract,
                  functionName: "packagePrice",
                  args: [tier],
                })) as bigint);
        }

        // Simulate first so a revert surfaces as a readable error before the
        // wallet opens.
        const { request } = await publicClient.simulateContract({
          ...activeMatrixContract,
          account: address,
          functionName: "buySoftwarePackageBatch",
          args: [activePaymentToken.address, track, startChapter, endChapter, maxTotalUsd],
        });

        const hash = await withWalletConfirmTimeout(
          writeContractAsync(request as any),
        );

        toast.loading("Purchase Submitted", {
          id: toastId,
          description: `${rangeLabel} purchase in progress. Transaction: ${hash.slice(
            0,
            10
          )}...${hash.slice(-8)}`,
        });

        const receipt = await publicClient.waitForTransactionReceipt({
          hash,
          confirmations: 1,
        });

        if (receipt.status === "success") {
          toast.success("Purchase Successful!", {
            id: toastId,
            description: `${rangeLabel} of ${trackName} unlocked.`,
            duration: 5000,
          });

          void notifyTelegramContractAlert("chapter-upgrade", hash, activeChain.id);

          if (address) {
            clearMatrixCache(address);
            // Show the bought track's new level immediately (this track only)...
            setUnlockOverride(address, track, endChapter);
            // ...then re-read until the chain reports it: public RPC nodes can lag a few blocks,
            // so a single refetch often returned the old levels.
            void (async () => {
              for (let attempt = 0; attempt < 20; attempt++) {
                await new Promise((resolve) => setTimeout(resolve, 2000));
                try {
                  const summary = (await publicClient.readContract({
                    ...franchiseLensContract,
                    functionName: "getLicenseFullSummary",
                    args: [address],
                  })) as { track1Unlocked: number; track2Unlocked: number };
                  const level = Number(track === 1 ? summary.track1Unlocked : summary.track2Unlocked);
                  if (level >= endChapter) break;
                } catch {
                  // keep polling
                }
              }
              await refetchAllData();
            })();
          } else {
            setTimeout(() => {
              refetchAllData();
            }, 2000);
          }
        } else {
          throw new Error("Transaction failed on-chain");
        }

        return hash;
      } catch (error: any) {
        console.error("Error buying software packages:", error);

        let errorMessage =
          franchiseErrorMessage(error) || "Failed to purchase software packages";
        if (error?.message?.includes("rejected") || error?.code === 4001) {
          errorMessage = "Transaction was rejected in your wallet";
        } else if (error?.message === WRONG_CHAIN_MESSAGE) {
          errorMessage = WRONG_CHAIN_MESSAGE;
        } else if (error?.message?.includes(REGISTRATION_UPGRADE_DISABLED_MESSAGE)) {
          errorMessage = REGISTRATION_UPGRADE_DISABLED_MESSAGE;
        } else if (error?.message?.includes("Invalid package range")) {
          errorMessage = "Choose a valid continuous package range.";
        } else if (error?.message?.includes("on-chain")) {
          errorMessage = "Transaction failed on-chain";
        } else if (error?.message?.includes("Wallet client not available")) {
          errorMessage =
            "Wallet not connected. Please connect your wallet first.";
        }

        toast.error("Purchase Failed", {
          id: toastId,
          description: errorMessage,
          duration: 7000,
        });

        throw error;
      } finally {
        setLoading(false);
      }
    },
    [
      chapterPrices,
      activePaymentToken.address,
      activeMatrixContract,
      activeChain.id,
      address,
      clearMatrixCache,
      ensureBsc,
      publicClient,
      refetchAllData,
      writeContractAsync,
    ]
  );

  const buyChapter = useCallback(
    (track: number, chapter: number, broadcastAcrossChains = false) =>
      buyChapterBatch(track, chapter, chapter, broadcastAcrossChains),
    [buyChapterBatch],
  );

  // Dashboard access uses the v2-to-v3 migrator contract.
  const migrateSelf = useCallback(async () => {
    const toastId = "migrate-self";

    try {
      setLoading(true);

      if (!publicClient) {
        throw new Error(
          "Wallet client not available. Please connect your wallet."
        );
      }
      if (!address) {
        throw new Error("Wallet address not available. Please reconnect your wallet.");
      }
      if (!isHubChain) {
        throw new Error("Migration must be submitted from BNB Smart Chain. Please switch your wallet to BSC first.");
      }

      toast.info("Preparing dashboard access...", {
        id: toastId,
        description: "Confirm the wallet transaction to continue.",
        duration: 10000,
      });

      const hash = await writeContractAsync({
        ...activeMigratorContract,
        functionName: "importUser",
        args: [address],
        value: BigInt(0),
      });

      toast.loading("Dashboard access submitted", {
        id: toastId,
        description: `Transaction: ${hash.slice(0, 10)}...${hash.slice(-8)}`,
      });

      const receipt = await publicClient.waitForTransactionReceipt({
        hash,
        confirmations: 1,
      });

      if (receipt.status === "success") {
        toast.success("Account updated", {
          id: toastId,
          description: "Your account has been updated. Refreshing dashboard data...",
          duration: 5000,
        });

        setTimeout(() => {
          refetchUserData({ showToast: false });
          refetchAllData({ showToast: false });
        }, 2000);
      } else {
        throw new Error("Dashboard access transaction failed on-chain");
      }

      return hash;
    } catch (error: any) {
      console.error("Error preparing dashboard access:", error);

      let errorMessage = "We could not complete dashboard access for this wallet.";
      if (error?.message?.includes("rejected") || error?.code === 4001) {
        errorMessage = "Transaction was rejected in your wallet";
      } else if (
        error?.message?.includes("UnclaimedBalanceOnV2") ||
        error?.message?.includes("0x1293e7bc")
      ) {
        errorMessage =
          "This wallet still has unresolved legacy account requirements. Please clear any remaining legacy claims or contact support before continuing.";
      } else if (error?.message?.includes("AlreadyMigrated")) {
        errorMessage = "This wallet already has dashboard access.";
      } else if (error?.message?.includes("NotInV2")) {
        errorMessage = "This wallet could not be matched to a legacy dashboard record.";
      } else if (error?.message?.includes("V2CallFailed")) {
        errorMessage = "We could not verify the legacy dashboard record for this wallet right now.";
      } else if (error?.message?.includes("ZeroAddress")) {
        errorMessage = "Wallet address is missing. Please reconnect your wallet";
      } else if (error?.message?.includes("Reentrancy")) {
        errorMessage = "Dashboard access is already being processed. Please wait";
      } else if (error?.message?.includes("not configured")) {
        errorMessage = "Required contract is not configured";
      } else if (error?.message?.includes("Wallet client not available")) {
        errorMessage =
          "Wallet not connected. Please connect your wallet first.";
      } else if (error?.message?.includes("on-chain")) {
        errorMessage = "Transaction failed on-chain";
      }

      toast.error("Dashboard Access Unavailable", {
        id: toastId,
        description: errorMessage,
        duration: 7000,
      });

      throw error;
    } finally {
      setLoading(false);
    }
  }, [
    writeContractAsync,
    address,
    publicClient,
    activeMigratorContract,
    refetchUserData,
    refetchAllData,
  ]);

  // Claim legacy royalty function
  const claimLegacyRoyalty = useCallback(
    async (amount?: string) => {
      const toastId = "claim-legacy-royalty";

      if (ROYALTY_CLAIMS_DISABLED) {
        toast.error("Claim Disabled", {
          id: toastId,
          description: ROYALTY_CLAIMS_DISABLED_MESSAGE,
          duration: 5000,
        });
        return;
      }

      try {
        const availableAmount = amount
          ? Number(amount)
          : toUsdtNumber(legacyClaimable);
        if (availableAmount <= 0) {
          toast.error("Claim Failed", {
            id: toastId,
            description: "No legacy royalty is available to claim.",
            duration: 5000,
          });
          return;
        }

        setLoading(true);

        if (!publicClient) {
          throw new Error(
            "Wallet client not available. Please connect your wallet."
          );
        }

        if (!legacyV2Configured) {
          throw new Error("Legacy V2 contract is not configured.");
        }

        const claimAmount = amount ? parseUnits(amount, 18) : BigInt(0);

        toast.info("Claiming Legacy Royalty...", {
          id: toastId,
          description: amount
            ? `Claiming ${amount} USDT from V1 royalty`
            : "Claiming all available V1 royalty",
          duration: 10000,
        });

        const hash = await writeContractAsync({
          ...legacyV2Contract,
          functionName: "claimLegacyRoyalty",
          args: [claimAmount],
        });

        toast.loading("Claim Submitted!", {
          id: toastId,
          description: `Claim transaction: ${hash.slice(0, 10)}...${hash.slice(
            -8
          )}`,
        });

        const receipt = await publicClient.waitForTransactionReceipt({
          hash,
          confirmations: 1,
        });

        if (receipt.status === "success") {
          toast.success("Legacy Royalty Claimed!", {
            id: toastId,
            description: "Successfully claimed V1 royalty!",
            duration: 5000,
          });

          void notifyTelegramContractAlert("royalty-claim", hash, activeChain.id);

          setTimeout(() => {
            refetchMigrationAndRoyaltyUI();
            refetchUserData();
          }, 2000);
        } else {
          throw new Error("Claim transaction failed on-chain");
        }

        return hash;
      } catch (error: any) {
        console.error("Error claiming legacy royalty:", error);

        let errorMessage = "Failed to claim legacy royalty";
        if (error?.message?.includes("rejected") || error?.code === 4001) {
          errorMessage = "Transaction was rejected in your wallet";
        } else if (error?.message?.includes("not configured")) {
          errorMessage = "Legacy V2 contract is not configured";
        } else if (error?.message?.includes("NoLegacyRoyalty")) {
          errorMessage = "No legacy royalty available to claim";
        } else if (error?.message?.includes("on-chain")) {
          errorMessage = "Claim transaction failed on-chain";
        } else if (error?.message?.includes("Wallet client not available")) {
          errorMessage =
            "Wallet not connected. Please connect your wallet first.";
        }

        toast.error("Claim Failed", {
          id: toastId,
          description: errorMessage,
          duration: 7000,
        });

        throw error;
      } finally {
        setLoading(false);
      }
    },
    [
      writeContractAsync,
      publicClient,
      legacyV2Configured,
      legacyV2Contract,
      legacyClaimable,
      refetchMigrationAndRoyaltyUI,
      refetchUserData,
    ]
  );

  const claimLegacyPendingRico = useCallback(
    async (amount?: string) => {
      const toastId = "claim-legacy-rico";

      if (RICO_CLAIM_DISABLED) {
        toast.error("Claim Disabled", {
          id: toastId,
          description: RICO_CLAIM_DISABLED_MESSAGE,
          duration: 5000,
        });
        return;
      }

      try {
        const available = amount ? Number(amount) : toUsdtNumber(ricoPending);
        if (available <= 0) {
          toast.error("Legacy RICO Claim Failed", {
            id: toastId,
            description: "No pending legacy RICO is available to claim.",
            duration: 5000,
          });
          return;
        }

        setLoading(true);

        if (!publicClient) {
          throw new Error(
            "Wallet client not available. Please connect your wallet."
          );
        }

        if (!legacyV2Configured) {
          throw new Error("Legacy V2 contract is not configured.");
        }

        const claimAmount = amount ? parseUnits(amount, 18) : BigInt(0);

        toast.info("Claiming Legacy RICO...", {
          id: toastId,
          description: amount
            ? `Claiming ${amount} legacy RICO tokens`
            : "Claiming all available legacy RICO tokens",
          duration: 10000,
        });

        const hash = await writeContractAsync({
          ...legacyV2Contract,
          functionName: "claimRico",
          args: [claimAmount],
        });

        toast.loading("Legacy RICO Claim Submitted!", {
          id: toastId,
          description: `Transaction: ${hash.slice(0, 10)}...${hash.slice(-8)}`,
        });

        const receipt = await publicClient.waitForTransactionReceipt({
          hash,
          confirmations: 1,
        });

        if (receipt.status === "success") {
          toast.success("Legacy RICO Claimed!", {
            id: toastId,
            description: "Successfully claimed pending legacy RICO.",
            duration: 5000,
          });

          setTimeout(() => {
            refetchRicoPending();
            refetchMigrationAndRoyaltyUI();
            refetchUserData({ showToast: false });
          }, 2000);
        } else {
          throw new Error("Legacy RICO claim transaction failed on-chain");
        }

        return hash;
      } catch (error: any) {
        console.error("Error claiming legacy RICO:", error);

        let errorMessage = "Failed to claim legacy RICO";
        if (error?.message?.includes("rejected") || error?.code === 4001) {
          errorMessage = "Transaction was rejected in your wallet";
        } else if (error?.message?.includes("NoRicoToClaim")) {
          errorMessage = "No pending legacy RICO is available to claim";
        } else if (error?.message?.includes("not configured")) {
          errorMessage = "Legacy V2 contract is not configured";
        } else if (error?.message?.includes("on-chain")) {
          errorMessage = "Legacy RICO claim transaction failed on-chain";
        } else if (error?.message?.includes("Wallet client not available")) {
          errorMessage =
            "Wallet not connected. Please connect your wallet first.";
        }

        toast.error("Legacy RICO Claim Failed", {
          id: toastId,
          description: errorMessage,
          duration: 7000,
        });

        throw error;
      } finally {
        setLoading(false);
      }
    },
    [
      writeContractAsync,
      publicClient,
      legacyV2Configured,
      legacyV2Contract,
      ricoPending,
      refetchRicoPending,
      refetchMigrationAndRoyaltyUI,
      refetchUserData,
    ]
  );

  // Claim RICO function
  const claimRico = useCallback(
    async (amount?: string) => {
      const toastId = "claim-rico";

      if (RICO_CLAIM_DISABLED) {
        toast.error("Claim Disabled", {
          id: toastId,
          description: RICO_CLAIM_DISABLED_MESSAGE,
          duration: 5000,
        });
        return;
      }

      try {
        setLoading(true);

        if (!publicClient) {
          throw new Error(
            "Wallet client not available. Please connect your wallet."
          );
        }

        await ensureBsc();

        const claimAmount = amount ? parseUnits(amount, 18) : BigInt(0);

        toast.info("Claiming RICO...", {
          id: toastId,
          description: amount
            ? `Claiming ${amount} RICO tokens`
            : "Claiming all available RICO tokens",
          duration: 10000,
        });

        const hash = await writeContractAsync({
          ...franchiseFarmingVaultContract,
          functionName: "claimRico",
          args: [claimAmount],
        });

        toast.loading("RICO Claim Submitted!", {
          id: toastId,
          description: `Transaction: ${hash.slice(0, 10)}...${hash.slice(-8)}`,
        });

        const receipt = await publicClient.waitForTransactionReceipt({
          hash,
          confirmations: 1,
        });

        if (receipt.status === "success") {
          toast.success("RICO Claimed Successfully!", {
            id: toastId,
            description: "RICO tokens claimed successfully!",
            duration: 5000,
          });

          setTimeout(() => {
            refetchRicoFarming();
            refetchUserData();
          }, 2000);
        } else {
          throw new Error("RICO claim transaction failed on-chain");
        }

        return hash;
      } catch (error: any) {
        console.error("Error claiming RICO:", error);

        let errorMessage =
          franchiseErrorMessage(error) || "Failed to claim RICO tokens";
        if (error?.message?.includes("rejected") || error?.code === 4001) {
          errorMessage = "Transaction was rejected in your wallet";
        } else if (error?.message?.includes("NoRicoToClaim")) {
          errorMessage = "No RICO tokens available to claim";
        } else if (error?.message?.includes("on-chain")) {
          errorMessage = "Claim transaction failed on-chain";
        } else if (error?.message?.includes("Wallet client not available")) {
          errorMessage =
            "Wallet not connected. Please connect your wallet first.";
        }

        toast.error("RICO Claim Failed", {
          id: toastId,
          description: errorMessage,
          duration: 7000,
        });

        throw error;
      } finally {
        setLoading(false);
      }
    },
    [
      ensureBsc,
      publicClient,
      refetchRicoFarming,
      refetchUserData,
      writeContractAsync,
    ]
  );

  // Claim V2 royalty function
  const claimRoyaltyV2 = useCallback(async () => {
    const toastId = "claim-royalty-v2";

    if (ROYALTY_CLAIMS_DISABLED) {
      toast.error("Claim Disabled", {
        id: toastId,
        description: ROYALTY_CLAIMS_DISABLED_MESSAGE,
        duration: 5000,
      });
      return;
    }

    try {
      const available = toUsdtNumber(royaltyV2);
      if (available <= 0) {
        toast.error("V2 Royalty Claim Failed", {
          id: toastId,
          description: "No V2 royalty is available to claim.",
          duration: 5000,
        });
        return;
      }

      setLoading(true);

      if (!publicClient) {
        throw new Error(
          "Wallet client not available. Please connect your wallet."
        );
      }
      if (!legacyV2Configured) {
        throw new Error("Legacy V2 contract is not configured.");
      }

      toast.info("Claiming V2 Royalty...", {
        id: toastId,
        description: "Claiming fresh V2 royalty earnings",
        duration: 10000,
      });

      const hash = await writeContractAsync({
        ...legacyV2Contract,
        functionName: "claimRoyaltyV2",
      });

      toast.loading("V2 Royalty Claim Submitted!", {
        id: toastId,
        description: `Transaction: ${hash.slice(0, 10)}...${hash.slice(-8)}`,
      });

      const receipt = await publicClient.waitForTransactionReceipt({
        hash,
        confirmations: 1,
      });

      if (receipt.status === "success") {
        toast.success("V2 Royalty Claimed!", {
          id: toastId,
          description: "Successfully claimed V2 royalty!",
          duration: 5000,
        });

        void notifyTelegramContractAlert("royalty-claim", hash, activeChain.id);

        setTimeout(() => {
          refetchRoyaltyV2();
          refetchMigrationAndRoyaltyUI();
          refetchUserData();
        }, 2000);
      } else {
        throw new Error("V2 royalty claim transaction failed on-chain");
      }

      return hash;
    } catch (error: any) {
      console.error("Error claiming V2 royalty:", error);

      let errorMessage = "Failed to claim V2 royalty";
      if (error?.message?.includes("rejected") || error?.code === 4001) {
        errorMessage = "Transaction was rejected in your wallet";
      } else if (error?.message?.includes("NoRoyalty")) {
        errorMessage = "No V2 royalty available to claim";
      } else if (error?.message?.includes("not configured")) {
        errorMessage = "Legacy V2 contract is not configured";
      } else if (error?.message?.includes("on-chain")) {
        errorMessage = "Claim transaction failed on-chain";
      } else if (error?.message?.includes("Wallet client not available")) {
        errorMessage =
          "Wallet not connected. Please connect your wallet first.";
      }

      toast.error("V2 Royalty Claim Failed", {
        id: toastId,
        description: errorMessage,
        duration: 7000,
      });

      throw error;
    } finally {
      setLoading(false);
    }
  }, [
    writeContractAsync,
    publicClient,
    legacyV2Contract,
    legacyV2Configured,
    royaltyV2,
    refetchRoyaltyV2,
    refetchMigrationAndRoyaltyUI,
    refetchUserData,
  ]);

  // Claim V3 royalty from the RoyaltyVault contract (not the Hub — Hub has
  // no claim function; see RoyaltyVault.sol).
  const claimRoyalty = useCallback(async () => {
    const toastId = "claim-royalty";

    if (ROYALTY_CLAIMS_DISABLED) {
      toast.error("Claim Disabled", {
        id: toastId,
        description: ROYALTY_CLAIMS_DISABLED_MESSAGE,
        duration: 5000,
      });
      return;
    }

    try {
      const available = toUsdtNumber(royaltyAvailable);
      if (available < MIN_ROYALTY_USDT) {
        toast.error("Claim Failed", {
          id: toastId,
          description: `Minimum claim is ${MIN_ROYALTY_USDT} USDT.`,
          duration: 5000,
        });
        return;
      }

      setLoading(true);

      if (!hubPublicClient) {
        throw new Error(
          "BSC client not available. Please reconnect your wallet."
        );
      }
      await ensureBsc();
      if (!address) {
        throw new Error(
          "Wallet address not available. Please reconnect your wallet."
        );
      }

      const bscPayoutTokens = royaltyPayoutTokens;
      const preferredToken =
        bscPayoutTokens.find(
          (token) =>
            token.address.toLowerCase() ===
            selectedRoyaltyPayoutTokenAddress?.toLowerCase(),
        ) || defaultRoyaltyPayoutToken;

      // claimRoyalty(token) caps the payout to both the USD pot AND the
      // vault's actual on-hand balance of that specific token — it never
      // reverts for a merely-low balance, it just pays out less. To honor
      // "switch to USDT if the chosen token can't cover it" without silently
      // shortchanging the user, compare each candidate's full, uncapped
      // pending amount against what viewClaimableInToken says that specific
      // token can actually deliver right now.
      const pendingUsd18 = (await hubPublicClient.readContract({
        ...royaltyVaultContract,
        functionName: "viewPendingRoyalty",
        args: [address],
      })) as bigint;

      if (pendingUsd18 <= BigInt(0)) {
        throw new Error("NoRoyalty: no royalty available to claim");
      }

      // Try the user's preferred token first, then fall back to the default
      // (USDT), then any other supported token.
      const candidateTokens = [
        preferredToken,
        ...(preferredToken.address !== defaultRoyaltyPayoutToken.address
          ? [defaultRoyaltyPayoutToken]
          : []),
        ...bscPayoutTokens.filter(
          (token) =>
            token.address !== preferredToken.address &&
            token.address !== defaultRoyaltyPayoutToken.address,
        ),
      ];

      let selectedPayoutToken: `0x${string}` | null = null;
      let selectedPayoutSymbol: string | null = null;
      let usedFallback = false;

      for (const token of candidateTokens) {
        const [availableUSD, rawAmount] = (await hubPublicClient.readContract({
          ...royaltyVaultContract,
          functionName: "viewClaimableInToken",
          args: [address, token.address],
        })) as readonly [bigint, bigint];

        if (rawAmount > BigInt(0) && availableUSD >= pendingUsd18) {
          selectedPayoutToken = token.address;
          selectedPayoutSymbol = token.symbol;
          usedFallback = token.address !== preferredToken.address;
          break;
        }
      }

      if (!selectedPayoutToken || !selectedPayoutSymbol) {
        throw new Error(
          "No payout token in the royalty vault currently has enough balance to fulfill this claim. Please try again after the vault is funded in a supported token."
        );
      }

      toast.info("Claiming Royalty...", {
        id: toastId,
        description: usedFallback
          ? `${preferredToken.symbol} balance in the vault is too low. Falling back to ${selectedPayoutSymbol}. Confirm the royalty claim in your wallet.`
          : `Confirm the royalty claim in your wallet. Payout token: ${selectedPayoutSymbol}.`,
        duration: 10000,
      });

      const hash = await writeContractAsync({
        ...royaltyVaultContract,
        chainId: 56,
        functionName: "claimRoyalty",
        args: [selectedPayoutToken],
      });

      toast.loading("Royalty Claim Submitted!", {
        id: toastId,
        description: `Transaction: ${hash.slice(0, 10)}...${hash.slice(-8)}`,
      });

      const receipt = await hubPublicClient.waitForTransactionReceipt({
        hash,
        confirmations: 1,
      });

      if (receipt.status === "success") {
        toast.success("Royalty Claimed!", {
          id: toastId,
          description: "Successfully claimed royalty.",
          duration: 5000,
        });

        void notifyTelegramContractAlert("royalty-claim", hash, 56);

        setTimeout(() => {
          refetchUserData({ showToast: false });
          refetchAllData({ showToast: false });
        }, 2000);
      } else {
        throw new Error("Royalty claim transaction failed on-chain");
      }

      return hash;
    } catch (error: any) {
      console.error("Error claiming royalty:", error);

      // viem wraps the on-chain revert reason in different places depending
      // on the wallet/provider (shortMessage, cause.reason, cause.shortMessage,
      // or a raw revert string embedded in message/details). Surface whatever
      // we can find instead of a generic string, so a revert we don't have an
      // explicit branch for (e.g. "Transfer failed" from the vault's payout
      // transfer) is still visible instead of being swallowed.
      const rawDetail: string =
        error?.shortMessage ||
        error?.cause?.shortMessage ||
        error?.cause?.reason ||
        error?.details ||
        error?.message ||
        "";

      let errorMessage = franchiseErrorMessage(error) || "Failed to claim royalty";
      if (rawDetail.includes("rejected") || error?.code === 4001) {
        errorMessage = "Transaction was rejected in your wallet";
      } else if (rawDetail.includes("NoRoyalty")) {
        errorMessage = "No royalty available to claim";
      } else if (rawDetail.includes("No payout token in the royalty vault")) {
        errorMessage =
          "Your royalty is recorded, but the vault does not currently hold a supported payout token balance for this claim.";
      } else if (
        rawDetail.includes("Transfer failed") ||
        rawDetail.includes("TransferFailed")
      ) {
        errorMessage =
          "The vault doesn't currently hold enough of the selected token to pay out this claim. Please try a different payout token or try again later.";
      } else if (rawDetail.includes("BNB Smart Chain")) {
        errorMessage =
          "Please switch your wallet to BNB Smart Chain to claim your royalty.";
      } else if (rawDetail.includes("on-chain")) {
        errorMessage = "Claim transaction failed on-chain";
      } else if (rawDetail.includes("Wallet client not available")) {
        errorMessage =
          "Wallet not connected. Please connect your wallet first.";
      } else if (rawDetail && !franchiseErrorMessage(error)) {
        errorMessage = `Failed to claim royalty: ${rawDetail.slice(0, 180)}`;
      }

      toast.error("Claim Failed", {
        id: toastId,
        description: errorMessage,
        duration: 9000,
      });

      throw error;
    } finally {
      setLoading(false);
    }
  }, [
    address,
    royaltyVaultContract,
    hubPublicClient,
    ensureBsc,
    refetchAllData,
    refetchUserData,
    royaltyAvailable,
    writeContractAsync,
    selectedRoyaltyPayoutTokenAddress,
    defaultRoyaltyPayoutToken,
  ]);

  const resolvedMigrationStatus = processMigrationStatus(migrationStatusData);
  const resolvedMigrationUI = processMigrationAndRoyaltyUI(migrationAndRoyaltyUI);
  const resolvedMigrationData: MigrationData = {
    ...resolvedMigrationUI,
    status: resolvedMigrationStatus.status,
    shouldMigrate: resolvedMigrationStatus.status === 1,
    canClaimLegacy: parseFloat(resolvedMigrationUI.legacyClaimable) > 0,
    hasV1: resolvedMigrationStatus.status === 1 || resolvedMigrationStatus.status === 2,
  };

  const unlockOverrideMap = useSyncExternalStore(subscribeUnlockOverrides, getUnlockOverrides, getServerUnlockOverrides);
  const parsedUserDataRaw = parseUserDataFromMultipleSources();
  const unlockOverride = address ? unlockOverrideMap[address.toLowerCase()] : undefined;
  const parsedUserData =
    unlockOverride && parsedUserDataRaw.exists
      ? {
          ...parsedUserDataRaw,
          track1Unlocked: Math.max(parsedUserDataRaw.track1Unlocked || 0, unlockOverride.t1),
          track2Unlocked: Math.max(parsedUserDataRaw.track2Unlocked || 0, unlockOverride.t2),
          hubTrack1Unlocked: Math.max(parsedUserDataRaw.hubTrack1Unlocked ?? 0, unlockOverride.t1),
          hubTrack2Unlocked: Math.max(parsedUserDataRaw.hubTrack2Unlocked ?? 0, unlockOverride.t2),
        }
      : parsedUserDataRaw;
  // Merge pre-migration values the contracts could not carry (see useLegacyStats): one partner
  // count, and RICO received on earlier versions added to "received" and "total".
  const addRico = (value: string, extra: bigint) => {
    if (extra === BigInt(0)) return value;
    try {
      return formatUnits(parseUnits(value || "0", 18) + extra, 18);
    } catch {
      return value;
    }
  };
  const legacyRico = parsedUserData.exists ? legacyRicoWei(legacyStats, address) : BigInt(0);
  const userData: UserData = {
    ...parsedUserData,
    partnersCount: parsedUserData.exists
      ? (BigInt(parsedUserData.partnersCount || "0") + BigInt(legacyPartners(legacyStats, address))).toString()
      : parsedUserData.partnersCount,
    ricoShouldHave: addRico(parsedUserData.ricoShouldHave, legacyRico),
    ricoSent: addRico(parsedUserData.ricoSent, legacyRico),
    migrationStatus: resolvedMigrationStatus,
    migrationData: resolvedMigrationData,
  };

  const formattedUsdtBalance = usdtBalance
    ? formatUnits(usdtBalance as bigint, activePaymentToken.decimals)
    : "0";
  const formattedUsdtAllowance = usdtAllowance
    ? formatUnits(usdtAllowance as bigint, activePaymentToken.decimals)
    : "0";
  const formattedPermit2Allowance = permit2Allowance
    ? formatUnits(permit2Allowance as bigint, activePaymentToken.decimals)
    : "0";

  return {
    // Contract interaction methods
    writeContract: writeContractAsync,
    contractConfig: activeMatrixContract,
    dashboardContractConfig: hubMatrixContract,
    isHubChain,
    dataScopeLabel: isHubChain
      ? "BNB Smart Chain"
      : "BNB Smart Chain (switch your wallet to BSC to transact)",
    walletChainId,
    ensureBsc,

    // Data
    userData,
    globalStats: globalStats as any,
    globalSummary: globalSummary as any,
    globalRicoFarming: globalRicoFarming as any,
    totalReaders: totalReaders as any,
    topEarners: topEarners as any,
    topReferrers: topReferrers as any,
    chapterPrices: chapterPrices as string[] | undefined,

    // Migration and royalty UI data
    migrationAndRoyaltyUI: resolvedMigrationData,

    // Individual data points
    legacyClaimable: legacyClaimable
      ? formatUnits(toBigIntValue(legacyClaimable), 18)
      : "0",
    royaltyV2: royaltyV2 ? formatUnits(toBigIntValue(royaltyV2), 18) : "0",
    royaltyPercentV2: royaltyPercentV2 ? Number(royaltyPercentV2) : 0,
    ricoPending: ricoPending ? formatUnits(toBigIntValue(ricoPending), 18) : "0",

    // Token addresses
    usdtAddress: usdtAddress as `0x${string}` | undefined,
    paymentTokenAddress: activePaymentToken.address,
    paymentTokenSymbol: activePaymentToken.symbol,
    paymentTokenDecimals: activePaymentToken.decimals,
    paymentTokenSupported: selectedPaymentTokenSupported,
    paymentTokens: franchisePaymentTokens,
    selectedPaymentTokenAddress: activePaymentToken.address,
    setSelectedPaymentTokenAddress,
    activeChain,
    rewardTokenAddress,

    // Royalty payout token selection (V3 claims, always on the BSC hub)
    royaltyPayoutTokens,
    selectedRoyaltyPayoutTokenAddress: activeRoyaltyPayoutToken.address,
    setSelectedRoyaltyPayoutTokenAddress,
    defaultRoyaltyPayoutToken,

    // Selected payment token data
    paymentTokenBalance: formattedUsdtBalance,
    paymentTokenAllowance: formattedUsdtAllowance,
    permit2Allowance: formattedPermit2Allowance,

    // Legacy aliases used by older components
    usdtBalance: formattedUsdtBalance,
    usdtAllowance: formattedUsdtAllowance,
    joinCost,

    // Find referrer functions
    findFreeTrack1Referrer,
    findFreeTrack2Referrer,

    // Matrix data fetching
    fetchTrack1Matrix,
    fetchTrack2Matrix,
    fetchAllTrack1Chapters,
    fetchAllTrack2Chapters,

    // Cache management
    clearMatrixCache,
    clearAllCache,
    matrixCache,

    // State
    loading,
    dataRefreshing,
    isConnected,

    // Actions
    approveUsdt,
    joinLibrary,
    buyChapter,
    buyChapterBatch,
    migrateSelf,
    claimLegacyRoyalty,
    claimLegacyPendingRico,
    claimRico,
    claimRoyaltyV2,
    claimRoyalty,

    // Refresh functions
    refetchUserData,
    refetchAllData,
    refetchGlobalStats,
    refetchGlobalSummary,
    refetchGlobalRicoFarming,
    refetchMigrationStatus,
    refetchMigrationAndRoyaltyUI,
  };
};
