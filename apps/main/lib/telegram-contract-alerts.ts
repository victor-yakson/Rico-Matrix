import "server-only";

import {
  type Abi,
  createPublicClient,
  decodeEventLog,
  decodeFunctionData,
  formatUnits,
  http,
  type Hex,
} from "viem";

import {
  CONTRACT_ABI,
  LEGACY_V2_CONTRACT_ADDRESS,
  BSC_ROYALTY_VAULT_ADDRESS,
  RICO_CHAIN_CONFIG,
} from "@rico-matrix/contracts";
import {
  RICO_MATRIX_HUB_ABI,
  RICO_MATRIX_SPOKE_ABI,
  ROYALTY_VAULT_ABI,
  FRANCHISE_HUB_ABI,
  FRANCHISE_ROYALTY_VAULT_ABI,
  FRANCHISE_ROYALTY_VAULT_ADDRESS,
} from "@rico-matrix/contracts";

export type MatrixAlertAction =
  | "registration"
  | "chapter-upgrade"
  | "royalty-claim";

type SupportedFunctionName =
  | "registerComputerLicense"
  | "buySoftwarePackageBatch"
  | "joinLibraryHub"
  | "joinLibraryHubWithPermit2"
  | "joinLibrarySpoke"
  | "buyChapterBatchHub"
  | "buyChapterBatchHubWithPermit2"
  | "buyChapterSpoke"
  | "claimRoyalty"
  | "claimRoyaltyV2"
  | "claimLegacyRoyalty";

type AlertBuildResult = {
  message: string;
  dedupeKey: string;
};

type ReaderSummary = {
  referrer: Hex;
  royaltyPoints: bigint;
  royaltyDebt: bigint;
  royaltiesClaimedV3: bigint;
};

const DEFAULT_CHANNEL = "@ricomatrixdapp";
const USDT_DECIMALS = 18;
const CACHE_TTL_MS = 1000 * 60 * 60 * 6;
// The franchise ABIs go first: the franchise RoyaltyVault's RoyaltyClaimed has
// the same signature as the old vault's, and the first match names the fields.
const TELEGRAM_CONTRACT_ABI = [
  ...FRANCHISE_HUB_ABI,
  ...FRANCHISE_ROYALTY_VAULT_ABI,
  ...RICO_MATRIX_HUB_ABI,
  ...RICO_MATRIX_SPOKE_ABI,
  ...CONTRACT_ABI,
  ...ROYALTY_VAULT_ABI,
] as unknown as Abi;

type TelegramAlertChainId = 1 | 56 | 137 | 8453;

type AlertChainConfig = {
  id: TelegramAlertChainId;
  name: string;
  matrix: Hex;
  explorerTxBaseUrl: string;
  rpcUrls: string[];
};

const supportedAlertChains: Record<TelegramAlertChainId, AlertChainConfig> = {
  1: {
    id: 1,
    name: "Ethereum",
    matrix: RICO_CHAIN_CONFIG[1].matrix,
    explorerTxBaseUrl: "https://etherscan.io/tx/",
    rpcUrls: [
      process.env.NEXT_PUBLIC_ETH_RPC_URL || "",
      process.env.ETH_RPC_URL || "",
      "https://ethereum-rpc.publicnode.com",
    ],
  },
  56: {
    id: 56,
    name: "BNB Smart Chain",
    matrix: RICO_CHAIN_CONFIG[56].matrix,
    explorerTxBaseUrl: "https://bscscan.com/tx/",
    rpcUrls: [
      process.env.NEXT_PUBLIC_BSC_RPC_URL || "",
      process.env.BSC_RPC_URL || "",
      process.env.RPC_URL || "",
      "https://bsc-dataseed.binance.org",
    ],
  },
  137: {
    id: 137,
    name: "Polygon",
    matrix: RICO_CHAIN_CONFIG[137].matrix,
    explorerTxBaseUrl: "https://polygonscan.com/tx/",
    rpcUrls: [
      process.env.NEXT_PUBLIC_POLYGON_RPC_URL || "",
      process.env.POLYGON_RPC_URL || "",
      "https://polygon-rpc.com",
    ],
  },
  8453: {
    id: 8453,
    name: "Base",
    matrix: RICO_CHAIN_CONFIG[8453].matrix,
    explorerTxBaseUrl: "https://basescan.org/tx/",
    rpcUrls: [
      process.env.NEXT_PUBLIC_BASE_RPC_URL || "",
      process.env.BASE_RPC_URL || "",
      "https://mainnet.base.org",
    ],
  },
};

const chapterTierLabels: Record<number, string> = {
  1: "Genesis Access",
  2: "Builder Access",
  3: "Momentum Access",
  4: "Gold Access",
  5: "Diamond Access",
  6: "Sapphire Access",
  7: "Emerald Access",
  8: "Titanium Access",
  9: "Platinum Access",
  10: "Elite Access",
  11: "Legacy Access",
  12: "Crown Access",
};

declare global {
  // eslint-disable-next-line no-var
  var __ricoTelegramAlertCache:
    | Map<string, number>
    | undefined;
}

function getCache() {
  if (!globalThis.__ricoTelegramAlertCache) {
    globalThis.__ricoTelegramAlertCache = new Map<string, number>();
  }

  return globalThis.__ricoTelegramAlertCache;
}

function cleanupCache(cache: Map<string, number>) {
  const now = Date.now();
  for (const [key, timestamp] of cache.entries()) {
    if (now - timestamp > CACHE_TTL_MS) {
      cache.delete(key);
    }
  }
}

function getAlertChain(chainId: number): AlertChainConfig {
  const chain = supportedAlertChains[chainId as TelegramAlertChainId];
  if (!chain) {
    throw new Error("Unsupported chain for Telegram alerting.");
  }

  return chain;
}

function getRpcUrl(chain: AlertChainConfig) {
  const rpcUrl = chain.rpcUrls.find((url) => url.trim());
  if (!rpcUrl) {
    throw new Error(`No RPC URL configured for ${chain.name}.`);
  }

  return rpcUrl;
}

function getPublicClient(chain: AlertChainConfig) {
  return createPublicClient({
    transport: http(getRpcUrl(chain)),
  });
}

function getTelegramConfig() {
  return {
    botToken: process.env.TELEGRAM_BOT_TOKEN || "",
    channel: process.env.TELEGRAM_ALERT_CHANNEL_ID || DEFAULT_CHANNEL,
  };
}

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function shortAddress(address: string) {
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}

function formatUsdt(amount: bigint) {
  const numeric = Number.parseFloat(formatUnits(amount, USDT_DECIMALS));
  return new Intl.NumberFormat("en-US", {
    minimumFractionDigits: numeric >= 1000 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(numeric);
}

function formatRoyaltyPercent(percent: bigint) {
  const numeric = Number(percent);
  return numeric > 100 ? `${numeric / 100}%` : `${numeric}%`;
}

function getTierLabel(chapter: number) {
  return chapterTierLabels[chapter] || `Chapter ${chapter} Access`;
}

function getTrackLabel(track: number) {
  return track === 1 ? "X3 Matrix" : "X6 Matrix";
}

function getCurrentChapterLabel(summary: ReaderSummary) {
  return summary.royaltiesClaimedV3 > BigInt(0)
    ? "Active license holder"
    : "Computer License";
}

function getTransactionUrl(chain: AlertChainConfig, hash: Hex) {
  return `${chain.explorerTxBaseUrl}${hash}`;
}

function isSupportedFunctionName(
  functionName: string,
): functionName is SupportedFunctionName {
  return (
    functionName === "registerComputerLicense" ||
    functionName === "buySoftwarePackageBatch" ||
    functionName === "joinLibraryHub" ||
    functionName === "joinLibraryHubWithPermit2" ||
    functionName === "joinLibrarySpoke" ||
    functionName === "buyChapterBatchHub" ||
    functionName === "buyChapterBatchHubWithPermit2" ||
    functionName === "buyChapterSpoke" ||
    functionName === "claimRoyalty" ||
    functionName === "claimRoyaltyV2" ||
    functionName === "claimLegacyRoyalty"
  );
}

function isExpectedContractTarget(to: Hex, chain: AlertChainConfig) {
  const target = to.toLowerCase();
  return (
    target === chain.matrix.toLowerCase() ||
    target === LEGACY_V2_CONTRACT_ADDRESS.toLowerCase() ||
    // The current royalty claim (claimRoyalty) goes to the RoyaltyVault on
    // BSC, never the Hub matrix contract — see RoyaltyVault.sol.
    (chain.id === 56 && target === BSC_ROYALTY_VAULT_ADDRESS.toLowerCase()) ||
    (chain.id === 56 && target === FRANCHISE_ROYALTY_VAULT_ADDRESS.toLowerCase())
  );
}

async function getVerifiedTransaction(hash: Hex, chain: AlertChainConfig) {
  const publicClient = getPublicClient(chain);
  const [tx, receipt] = await Promise.all([
    publicClient.getTransaction({ hash }),
    publicClient.getTransactionReceipt({ hash }),
  ]);

  if (!tx.to || !isExpectedContractTarget(tx.to, chain)) {
    throw new Error(`Transaction was not sent to the Rico Matrix contract on ${chain.name}.`);
  }

  if (receipt.status !== "success") {
    throw new Error("Transaction did not complete successfully on-chain.");
  }

  const decoded = decodeFunctionData({
    abi: TELEGRAM_CONTRACT_ABI,
    data: tx.input,
  });

  if (!isSupportedFunctionName(decoded.functionName)) {
    throw new Error("Unsupported contract call for Telegram alerting.");
  }

  return {
    publicClient,
    chain,
    tx,
    receipt,
    functionName: decoded.functionName,
    args: (decoded.args || []) as readonly unknown[],
  };
}

function decodeMatchingEvent<TArgs extends Record<string, unknown>>(
  eventName: string,
  logs: Array<{ data: Hex; topics: readonly Hex[] }>,
) {
  for (const log of logs) {
    try {
      const decoded = decodeEventLog({
        abi: TELEGRAM_CONTRACT_ABI,
        data: log.data,
        topics: log.topics as any,
        strict: false,
      });

      if (decoded.eventName === eventName) {
        return decoded.args as unknown as TArgs;
      }
    } catch {
      continue;
    }
  }

  return null;
}

async function readReaderSummary(
  publicClient: ReturnType<typeof getPublicClient>,
  chain: AlertChainConfig,
  reader: Hex,
) {
  try {
    if (chain.id === 56) {
      // Franchise hub: licenses() has no royalty fields; those live in the vault.
      const [license, account] = await Promise.all([
        publicClient.readContract({
          address: chain.matrix,
          abi: FRANCHISE_HUB_ABI,
          functionName: "licenses",
          args: [reader],
        }),
        publicClient.readContract({
          address: FRANCHISE_ROYALTY_VAULT_ADDRESS,
          abi: FRANCHISE_ROYALTY_VAULT_ABI,
          functionName: "accounts",
          args: [reader],
        }),
      ]);
      return {
        referrer: license[1],
        royaltyPoints: account[0],
        royaltyDebt: account[1],
        royaltiesClaimedV3: account[3],
      };
    }

    const summaryResult = (await publicClient.readContract({
      address: chain.matrix,
      abi: RICO_MATRIX_HUB_ABI,
      functionName: "readers",
      args: [reader],
    })) as unknown as readonly [bigint, Hex, bigint, bigint, bigint, bigint];

    return {
      referrer: summaryResult[1],
      royaltyPoints: summaryResult[3],
      royaltyDebt: summaryResult[4],
      royaltiesClaimedV3: summaryResult[5],
    };
  } catch {
    return {
      referrer: "0x0000000000000000000000000000000000000000" as Hex,
      royaltyPoints: BigInt(0),
      royaltyDebt: BigInt(0),
      royaltiesClaimedV3: BigInt(0),
    };
  }
}

async function readChapterPrice(
  publicClient: ReturnType<typeof getPublicClient>,
  chain: AlertChainConfig,
  chapter: number,
) {
  if (chain.id === 56) {
    return (await publicClient.readContract({
      address: chain.matrix,
      abi: FRANCHISE_HUB_ABI,
      functionName: "packagePrice",
      args: [chapter],
    })) as bigint;
  }
  return (await publicClient.readContract({
    address: chain.matrix,
    abi: RICO_MATRIX_HUB_ABI,
    functionName: "chapterPrice",
    args: [chapter],
  })) as bigint;
}

export type VerifiedRegistrationInfo = {
  user: Hex;
  referrer: Hex;
  amountUSD: bigint;
  chainId: number;
};

// Shared with lib/giveaway-relay.ts: independently re-verifies a registration
// tx on-chain (never trusts a client-supplied amount) so the relay can credit
// the RicoGiveawayEngine with the real referrer/USD paid.
export async function getVerifiedRegistrationInfo(
  hash: Hex,
  chainId: number,
): Promise<VerifiedRegistrationInfo> {
  const chain = getAlertChain(chainId);
  const { publicClient, tx, receipt, functionName, args } =
    await getVerifiedTransaction(hash, chain);

  if (
    functionName !== "registerComputerLicense" &&
    functionName !== "joinLibraryHub" &&
    functionName !== "joinLibraryHubWithPermit2" &&
    functionName !== "joinLibrarySpoke"
  ) {
    throw new Error("Transaction is not a license registration.");
  }
  const licensed = decodeMatchingEvent<{
    licenseHolder: Hex;
    referrerLicense: Hex;
  }>("ComputerLicenseRegistered", receipt.logs as Array<{ data: Hex; topics: readonly Hex[] }>);

  const joined = decodeMatchingEvent<{
    user: Hex;
    referrer: Hex;
    totalUSD: bigint;
  }>("JoinedHub", receipt.logs as Array<{ data: Hex; topics: readonly Hex[] }>);
  const spokeOrder = decodeMatchingEvent<{
    user: Hex;
    referrer: Hex;
    totalUSD: bigint;
  }>("OrderSubmitted", receipt.logs as Array<{ data: Hex; topics: readonly Hex[] }>);

  // registerComputerLicense(referrer, token); the old joins put the token first.
  const referrerArg = (
    functionName === "registerComputerLicense" ? args[0] : args[1]
  ) as Hex | undefined;
  const user = licensed?.licenseHolder || joined?.user || spokeOrder?.user || tx.from;
  const referrer =
    licensed?.referrerLicense ||
    joined?.referrer ||
    spokeOrder?.referrer ||
    referrerArg ||
    ("0x0000000000000000000000000000000000000000" as Hex);
  // A franchise registration pays package 1 on both tracks.
  const amountUSD =
    joined?.totalUSD ||
    spokeOrder?.totalUSD ||
    (await readChapterPrice(publicClient, chain, 1)) *
      (licensed ? BigInt(2) : BigInt(1));

  return { user, referrer, amountUSD, chainId: chain.id };
}

export type VerifiedChapterPurchaseInfo = {
  user: Hex;
  amountUSD: bigint;
  chainId: number;
};

// Shared with lib/giveaway-relay.ts — see getVerifiedRegistrationInfo above.
export async function getVerifiedChapterPurchaseInfo(
  hash: Hex,
  chainId: number,
): Promise<VerifiedChapterPurchaseInfo> {
  const chain = getAlertChain(chainId);
  const { tx, receipt, functionName } = await getVerifiedTransaction(hash, chain);

  if (
    functionName !== "buySoftwarePackageBatch" &&
    functionName !== "buyChapterBatchHub" &&
    functionName !== "buyChapterBatchHubWithPermit2" &&
    functionName !== "buyChapterSpoke"
  ) {
    throw new Error("Transaction is not a package purchase.");
  }
  const packagePurchased = decodeMatchingEvent<{
    licenseHolder: Hex;
    totalUSD: bigint;
  }>("SoftwarePackagePurchased", receipt.logs as Array<{ data: Hex; topics: readonly Hex[] }>);

  const chapterPurchased = decodeMatchingEvent<{
    user: Hex;
    totalUSD: bigint;
  }>("ChapterPurchasedHub", receipt.logs as Array<{ data: Hex; topics: readonly Hex[] }>);
  const spokeOrder = decodeMatchingEvent<{
    user: Hex;
    totalUSD: bigint;
  }>("OrderSubmitted", receipt.logs as Array<{ data: Hex; topics: readonly Hex[] }>);

  const user =
    packagePurchased?.licenseHolder || chapterPurchased?.user || spokeOrder?.user || tx.from;
  const amountUSD =
    packagePurchased?.totalUSD ||
    chapterPurchased?.totalUSD ||
    spokeOrder?.totalUSD ||
    BigInt(0);

  return { user, amountUSD, chainId: chain.id };
}

async function buildRegistrationAlert(
  hash: Hex,
  chain: AlertChainConfig,
): Promise<AlertBuildResult> {
  const { publicClient, tx, receipt, functionName, args } =
    await getVerifiedTransaction(hash, chain);

  if (
    functionName !== "registerComputerLicense" &&
    functionName !== "joinLibraryHub" &&
    functionName !== "joinLibraryHubWithPermit2" &&
    functionName !== "joinLibrarySpoke"
  ) {
    throw new Error("Transaction is not a license registration.");
  }
  const licensed = decodeMatchingEvent<{
    licenseHolder: Hex;
    referrerLicense: Hex;
  }>("ComputerLicenseRegistered", receipt.logs as Array<{ data: Hex; topics: readonly Hex[] }>);

  const joined = decodeMatchingEvent<{
    user: Hex;
    referrer: Hex;
    totalUSD: bigint;
  }>("JoinedHub", receipt.logs as Array<{ data: Hex; topics: readonly Hex[] }>);
  const spokeOrder = decodeMatchingEvent<{
    user: Hex;
    referrer: Hex;
    totalUSD: bigint;
  }>("OrderSubmitted", receipt.logs as Array<{ data: Hex; topics: readonly Hex[] }>);

  const referrerArg = (
    functionName === "registerComputerLicense" ? args[0] : args[1]
  ) as Hex | undefined;
  const reader = licensed?.licenseHolder || joined?.user || spokeOrder?.user || tx.from;
  const referrer =
    licensed?.referrerLicense ||
    joined?.referrer ||
    spokeOrder?.referrer ||
    referrerArg ||
    "0x0000000000000000000000000000000000000000";
  // JoinedHub/OrderSubmitted both carry the real totalUSD paid for this
  // specific registration — reading chapter 1's current price as a fallback
  // is only a last resort if neither event decoded, and would understate a
  // hub join anyway (that's priced at 2x chapter 1, one unlock per track).
  const amountPaid =
    joined?.totalUSD ||
    spokeOrder?.totalUSD ||
    (await readChapterPrice(publicClient, chain, 1)) *
      (licensed ? BigInt(2) : BigInt(1));

  const message = [
    "🥳 <b>NEW COMPUTER LICENSE REGISTERED!</b>",
    "",
    `🌐 <b>Network:</b> ${escapeHtml(chain.name)}`,
    `👤 <b>User:</b> <code>${escapeHtml(shortAddress(reader))}</code>`,
    `🧬 <b>Sponsor:</b> <code>${escapeHtml(shortAddress(referrer))}</code>`,
    "🏆 <b>Starting Package:</b> Package 1",
    `💳 <b>Amount Paid:</b> ${escapeHtml(formatUsdt(amountPaid))} USD`,
    `🔗 <b>Tx Hash:</b> <a href="${escapeHtml(getTransactionUrl(chain, hash))}">View Transaction</a>`,
    "",
    "⚡️ Welcome to the Rico Ecosystem! The matrix is expanding. 🚀",
  ].join("\n");

  return {
    message,
    dedupeKey: `${chain.id}:registration:${hash}`,
  };
}

async function buildChapterUpgradeAlert(
  hash: Hex,
  chain: AlertChainConfig,
): Promise<AlertBuildResult> {
  const { tx, receipt, functionName, args } = await getVerifiedTransaction(hash, chain);

  if (
    functionName !== "buySoftwarePackageBatch" &&
    functionName !== "buyChapterBatchHub" &&
    functionName !== "buyChapterBatchHubWithPermit2" &&
    functionName !== "buyChapterSpoke"
  ) {
    throw new Error("Transaction is not a package purchase.");
  }
  const packagePurchased = decodeMatchingEvent<{
    licenseHolder: Hex;
    totalUSD: bigint;
  }>("SoftwarePackagePurchased", receipt.logs as Array<{ data: Hex; topics: readonly Hex[] }>);

  const track = Number(args[1] as number | bigint);
  const chapter = Number(args[2] as number | bigint);
  const endChapter = Number(args[3] as number | bigint);
  const isBatch = chapter !== endChapter;
  const chapterPurchased = decodeMatchingEvent<{
    user: Hex;
    track: number;
    startCh: number;
    endCh: number;
    totalUSD: bigint;
  }>("ChapterPurchasedHub", receipt.logs as Array<{ data: Hex; topics: readonly Hex[] }>);
  const spokeOrder = decodeMatchingEvent<{
    user: Hex;
    totalUSD: bigint;
  }>("OrderSubmitted", receipt.logs as Array<{ data: Hex; topics: readonly Hex[] }>);

  const reader =
    packagePurchased?.licenseHolder || chapterPurchased?.user || spokeOrder?.user || tx.from;
  const contractValue =
    packagePurchased?.totalUSD ||
    chapterPurchased?.totalUSD ||
    spokeOrder?.totalUSD ||
    BigInt(0);
  const trackLabel = getTrackLabel(track);
  const chapterLabel = isBatch
    ? `Packages ${chapter}-${endChapter}`
    : `Package ${chapter}`;
  const tierLabel = isBatch
    ? `${getTierLabel(chapter)} to ${getTierLabel(endChapter)}`
    : getTierLabel(chapter);

  const message = [
    isBatch
      ? "🚀 <b>SOFTWARE PACKAGES UNLOCKED!</b>"
      : "🚀 <b>SOFTWARE PACKAGE UNLOCKED!</b>",
    "",
    `🌐 <b>Network:</b> ${escapeHtml(chain.name)}`,
    `👤 <b>User:</b> <code>${escapeHtml(shortAddress(reader))}</code>`,
    `🧭 <b>Matrix Track:</b> ${escapeHtml(trackLabel)}`,
    `⬆️ <b>Upgraded To:</b> ${chapterLabel}`,
    `💎 <b>New Tier:</b> ${escapeHtml(tierLabel)}`,
    `💰 <b>Contract Value:</b> ${escapeHtml(formatUsdt(contractValue))} USD`,
    `🔗 <b>Tx Hash:</b> <a href="${escapeHtml(getTransactionUrl(chain, hash))}">View Transaction</a>`,
    "",
    "🔮 Leveling up the franchise. Higher packages, higher rewards! 🔥",
  ].join("\n");

  return {
    message,
    dedupeKey: `${chain.id}:chapter-upgrade:${hash}`,
  };
}

async function buildRoyaltyClaimAlert(
  hash: Hex,
  chain: AlertChainConfig,
): Promise<AlertBuildResult> {
  const { publicClient, tx, receipt, functionName } =
    await getVerifiedTransaction(hash, chain);

  const legacyClaim = decodeMatchingEvent<{
    reader: Hex;
    amount: bigint;
  }>("LegacyRoyaltyClaimed", receipt.logs as Array<{ data: Hex; topics: readonly Hex[] }>);

  // "RoyaltyClaimed" is emitted by two different contracts with different
  // field names: the legacy V2 contract (reader, amount) and the current
  // RoyaltyVault (user, token, amountUSD) — try both shapes.
  const legacyStyleClaim = decodeMatchingEvent<{
    reader: Hex;
    amount: bigint;
  }>("RoyaltyClaimed", receipt.logs as Array<{ data: Hex; topics: readonly Hex[] }>);
  const vaultClaim = decodeMatchingEvent<{
    licenseHolder?: Hex;
    user?: Hex;
    amountUSD: bigint;
  }>("RoyaltyClaimed", receipt.logs as Array<{ data: Hex; topics: readonly Hex[] }>);

  const reader =
    legacyClaim?.reader ||
    legacyStyleClaim?.reader ||
    vaultClaim?.licenseHolder ||
    vaultClaim?.user ||
    tx.from;
  const amount =
    legacyClaim?.amount ||
    legacyStyleClaim?.amount ||
    vaultClaim?.amountUSD ||
    BigInt(0);
  const summary = await readReaderSummary(publicClient, chain, reader);

  const claimLabel =
    functionName === "claimRoyaltyV2" || functionName === "claimLegacyRoyalty"
      ? "V2 Royalty"
      : "Current Royalty";

  const message = [
    "💸 <b>ROYALTY PAYOUT CLAIMED!</b>",
    "",
    `🌐 <b>Network:</b> ${escapeHtml(chain.name)}`,
    `👤 <b>Claimant:</b> <code>${escapeHtml(shortAddress(reader))}</code>`,
    `👑 <b>Claim Type:</b> ${escapeHtml(claimLabel)}`,
    `📚 <b>License:</b> ${escapeHtml(getCurrentChapterLabel(summary))}`,
    `📊 <b>Royalty Points:</b> ${escapeHtml(summary.royaltyPoints.toString())}`,
    `💵 <b>Amount Claimed:</b> ${escapeHtml(formatUsdt(amount))} USD`,
    `🔗 <b>Tx Hash:</b> <a href="${escapeHtml(getTransactionUrl(chain, hash))}">View Transaction</a>`,
    "",
    "✨ Enjoy your royalty-powered passive income. Keep growing, keep earning! 👑",
  ].join("\n");

  return {
    message,
    dedupeKey: `${chain.id}:royalty-claim:${hash}`,
  };
}

async function buildAlert(
  action: MatrixAlertAction,
  hash: Hex,
  chainId: number,
): Promise<AlertBuildResult> {
  const chain = getAlertChain(chainId);

  switch (action) {
    case "registration":
      return buildRegistrationAlert(hash, chain);
    case "chapter-upgrade":
      return buildChapterUpgradeAlert(hash, chain);
    case "royalty-claim":
      return buildRoyaltyClaimAlert(hash, chain);
    default:
      throw new Error("Unsupported alert action.");
  }
}

async function postTelegramMessage(message: string) {
  const { botToken, channel } = getTelegramConfig();

  if (!botToken) {
    throw new Error(
      "Missing TELEGRAM_BOT_TOKEN. Add the bot token to enable contract alerts.",
    );
  }

  const response = await fetch(
    `https://api.telegram.org/bot${botToken}/sendMessage`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        chat_id: channel,
        text: `💎 <b>RICO Matrix Smart Contract Alerts</b>\n\n${message}\n\n🌐 <a href="https://ricomatrix.com">ricomatrix.com</a>`,
        parse_mode: "HTML",
        disable_web_page_preview: true,
      }),
    },
  );

  if (!response.ok) {
    const body = await response.text();
    throw new Error(
      `Telegram API rejected the alert (${response.status}): ${body}`,
    );
  }
}

export async function sendMatrixContractAlert(params: {
  action: MatrixAlertAction;
  txHash: Hex;
  chainId: number;
}) {
  const cache = getCache();
  cleanupCache(cache);

  const built = await buildAlert(params.action, params.txHash, params.chainId);

  if (cache.has(built.dedupeKey)) {
    return {
      ok: true,
      duplicate: true,
      action: params.action,
      txHash: params.txHash,
      chainId: params.chainId,
    };
  }

  await postTelegramMessage(built.message);
  cache.set(built.dedupeKey, Date.now());

  return {
    ok: true,
    duplicate: false,
    action: params.action,
    txHash: params.txHash,
    chainId: params.chainId,
  };
}
