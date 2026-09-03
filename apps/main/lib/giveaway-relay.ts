import "server-only";

import { createPublicClient, createWalletClient, http, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { bsc } from "viem/chains";

import { RICO_GIVEAWAY_ENGINE_ADDRESS } from "@rico-matrix/contracts";
import { RICO_GIVEAWAY_ENGINE_ABI } from "@rico-matrix/contracts";
import {
  getVerifiedChapterPurchaseInfo,
  getVerifiedRegistrationInfo,
} from "./telegram-contract-alerts";

export type GiveawayRelayAction = "registration" | "chapter-upgrade";

type RelayResult = {
  ok: true;
  skipped: boolean;
  relayTxHash?: Hex;
};

const ZERO_ADDRESS = "0x0000000000000000000000000000000000000000" as Hex;
const CACHE_TTL_MS = 1000 * 60 * 60 * 6;

declare global {
  // eslint-disable-next-line no-var
  var __ricoGiveawayRelayCache: Map<string, number> | undefined;
}

function getCache() {
  if (!globalThis.__ricoGiveawayRelayCache) {
    globalThis.__ricoGiveawayRelayCache = new Map<string, number>();
  }
  return globalThis.__ricoGiveawayRelayCache;
}

function cleanupCache(cache: Map<string, number>) {
  const now = Date.now();
  for (const [key, timestamp] of cache.entries()) {
    if (now - timestamp > CACHE_TTL_MS) {
      cache.delete(key);
    }
  }
}

function getRelayerAccount() {
  const key = process.env.GIVEAWAY_RELAYER_PRIVATE_KEY;
  if (!key) {
    throw new Error(
      "Missing GIVEAWAY_RELAYER_PRIVATE_KEY. Add the giveaway relayer key to enable reward recording.",
    );
  }
  return privateKeyToAccount(key as Hex);
}

function getBscRpcUrl() {
  const rpcUrl =
    process.env.BSC_RPC_URL ||
    process.env.NEXT_PUBLIC_BSC_RPC_URL ||
    process.env.RPC_URL ||
    "https://bsc-dataseed.binance.org";
  return rpcUrl;
}

export async function recordGiveawayActivity(params: {
  action: GiveawayRelayAction;
  txHash: Hex;
  chainId: number;
}): Promise<RelayResult> {
  const cache = getCache();
  cleanupCache(cache);

  const dedupeKey = `${params.chainId}:${params.action}:${params.txHash}`;
  if (cache.has(dedupeKey)) {
    return { ok: true, skipped: true };
  }

  const rpcUrl = getBscRpcUrl();
  const publicClient = createPublicClient({ chain: bsc, transport: http(rpcUrl) });
  const walletClient = createWalletClient({
    account: getRelayerAccount(),
    chain: bsc,
    transport: http(rpcUrl),
  });

  const giveawayContract = {
    address: RICO_GIVEAWAY_ENGINE_ADDRESS,
    abi: RICO_GIVEAWAY_ENGINE_ABI,
  } as const;

  const relayHash = await (async () => {
    if (params.action === "registration") {
      const info = await getVerifiedRegistrationInfo(params.txHash, params.chainId);
      if (info.amountUSD <= BigInt(0)) return null;

      return walletClient.writeContract({
        ...giveawayContract,
        functionName: "recordDirectJoin",
        args: [info.user, info.referrer, info.amountUSD],
      });
    }

    const info = await getVerifiedChapterPurchaseInfo(params.txHash, params.chainId);
    if (info.amountUSD <= BigInt(0)) return null;

    // Referrer is intentionally left unresolved here — recordChapterPurchase
    // falls back to the stored referrer (or a live Hub lookup) on-chain when
    // given the zero address.
    return walletClient.writeContract({
      ...giveawayContract,
      functionName: "recordChapterPurchase",
      args: [info.user, ZERO_ADDRESS, info.amountUSD],
    });
  })();

  if (!relayHash) {
    return { ok: true, skipped: true };
  }

  const receipt = await publicClient.waitForTransactionReceipt({
    hash: relayHash,
    confirmations: 1,
  });

  if (receipt.status !== "success") {
    throw new Error("Giveaway activity recording failed on-chain.");
  }

  cache.set(dedupeKey, Date.now());

  return { ok: true, skipped: false, relayTxHash: relayHash };
}
