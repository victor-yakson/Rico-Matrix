import "server-only";
import {
  createPublicClient,
  decodeEventLog,
  decodeFunctionData,
  http,
  type Hex,
} from "viem";
import { LIBRARY_ABI, LIBRARY_CONTRACT_ADDRESS } from "@rico-matrix/contracts";

/**
 * ENVIRONMENT CONFIGURATION
 * We use getter functions or safe checks to prevent the Node.js process
 * from crashing if an environment variable is missing or malformed.
 */
// Falls back to the public BSC endpoint instead of throwing: this module is imported by API routes,
// and a throw at import time fails `next build` (page-data collection) in any environment that
// lacks the variable, e.g. Vercel preview deployments.
const PUBLIC_BSC_RPC = "https://bsc-dataseed.binance.org";
const configuredRpc = process.env.BSC_RPC_URL || process.env.NEXT_PUBLIC_BSC_RPC_URL || "";
const rpcUrl =
  configuredRpc && configuredRpc !== "YOUR_RPC_URL" ? configuredRpc : PUBLIC_BSC_RPC;

// Ensure the contract address is typed correctly
const contractAddress =
  (process.env.CONTRACT_ADDRESS as Hex) || (LIBRARY_CONTRACT_ADDRESS as Hex);

if (rpcUrl === PUBLIC_BSC_RPC) {
  console.warn("⚠️ BSC RPC URL is not configured; using the public BSC endpoint.");
}

/**
 * 1. CLIENT INITIALIZATION
 */
export const publicClient = createPublicClient({
  transport: http(rpcUrl),
});

/**
 * 2. CONTRACT READ HELPER
 */
export const readContract = async <
  TFunctionName extends "hasAccess" | "getBook" | "uri" | "books" | "balanceOf",
>(
  functionName: TFunctionName,
  args: readonly unknown[],
) => {
  return publicClient.readContract({
    address: contractAddress,
    abi: LIBRARY_ABI,
    functionName,
    args,
  } as any);
};

/**
 * 3. TRANSACTION HELPERS
 */
export const getListBookArgsFromTx = async (hash: Hex) => {
  const tx = await publicClient.getTransaction({ hash });
  const decoded = decodeFunctionData({
    abi: LIBRARY_ABI,
    data: tx.input,
  });

  if (decoded.functionName !== "listBook") {
    throw new Error("Transaction is not a listBook call.");
  }

  const args = decoded.args as [string, bigint, Hex];
  return {
    cid: args[0],
    priceWei: args[1].toString(),
    payoutWallet: args[2],
  };
};

export const getListBookCallFromTx = async (hash: Hex) => {
  const tx = await publicClient.getTransaction({ hash });
  const decoded = decodeFunctionData({
    abi: LIBRARY_ABI,
    data: tx.input,
  });

  if (decoded.functionName !== "listBook") {
    throw new Error("Transaction is not a listBook call.");
  }

  const args = decoded.args as [string, bigint, Hex];
  return {
    cid: args[0],
    priceWei: args[1].toString(),
    payoutWallet: args[2],
    sender: tx.from,
    to: tx.to,
  };
};

export const getDecodedContractCallFromTx = async (hash: Hex) => {
  const tx = await publicClient.getTransaction({ hash });
  const decoded = decodeFunctionData({
    abi: LIBRARY_ABI,
    data: tx.input,
  });

  return {
    functionName: decoded.functionName,
    args: (decoded.args || []) as readonly unknown[],
    sender: tx.from,
    to: tx.to,
  };
};

export const getTransactionStatus = async (hash: Hex) => {
  const receipt = await publicClient.getTransactionReceipt({ hash });
  return receipt.status;
};

export const getBookListedFromReceipt = async (hash: Hex) => {
  const receipt = await publicClient.getTransactionReceipt({ hash });
  let bookId: string | null = null;
  let author: Hex | null = null;
  let priceWei: string | null = null;

  for (const log of receipt.logs) {
    try {
      const decoded = decodeEventLog({
        abi: LIBRARY_ABI,
        data: log.data,
        topics: log.topics,
        strict: false,
      });

      if (decoded.eventName === "BookListed") {
        const args = decoded.args as {
          bookId: bigint;
          author: Hex;
          price: bigint;
        };
        bookId = args.bookId.toString();
        author = args.author;
        priceWei = args.price.toString();
        break;
      }
    } catch {
      continue; // Skip logs that don't match our ABI
    }
  }

  return {
    status: receipt.status,
    bookId,
    author,
    priceWei,
  };
};
