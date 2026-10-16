import { erc20Abi } from "viem";
import {
  FRANCHISE_HUB_ABI,
  FRANCHISE_ROYALTY_VAULT_ABI,
  FRANCHISE_FARMING_VAULT_ABI,
  FRANCHISE_CAREER_VAULT_ABI,
  FRANCHISE_MIGRATOR_ABI,
} from "./franchiseAbi";

// RICO franchise suite on BNB Smart Chain (RoyaltyTradingHub + vaults).
// Single-chain: there are no spokes, so every read and write goes to chain 56.
// Every contract and library in the suite is verified on BscScan; the admin
// pages in apps/main are the in-app way to call the owner functions.

export const FRANCHISE_CHAIN_ID = 56 as const;

export const FRANCHISE_HUB_ADDRESS =
  (process.env.NEXT_PUBLIC_FRANCHISE_HUB_ADDRESS as `0x${string}`) ||
  "0x3E679740Bcbb8948bC76966FE5956fCE5dA64f7f";
export const FRANCHISE_ROYALTY_VAULT_ADDRESS =
  (process.env.NEXT_PUBLIC_FRANCHISE_ROYALTY_VAULT_ADDRESS as `0x${string}`) ||
  "0xDc11af7fb7F09B1587B56160a76A78A4ea426Bd6";
export const FRANCHISE_FARMING_VAULT_ADDRESS =
  (process.env.NEXT_PUBLIC_FRANCHISE_FARMING_VAULT_ADDRESS as `0x${string}`) ||
  "0x3fF08C086E2eA49f6cdDcD308AD6d7dd6485749E";
export const FRANCHISE_CAREER_VAULT_ADDRESS =
  (process.env.NEXT_PUBLIC_FRANCHISE_CAREER_VAULT_ADDRESS as `0x${string}`) ||
  "0x20Ffc4b8b334Ea29218931fED68067F7Aeb79b00";
export const FRANCHISE_MIGRATOR_ADDRESS =
  (process.env.NEXT_PUBLIC_FRANCHISE_MIGRATOR_ADDRESS as `0x${string}`) ||
  "0xaF71BC6561080374b5Ee0a643C50A83e942F223A";
export const FRANCHISE_RICO_TOKEN_ADDRESS =
  (process.env.NEXT_PUBLIC_FRANCHISE_RICO_TOKEN_ADDRESS as `0x${string}`) ||
  "0x849Bc3F33E99ff8E8637AE507bDa2517920f308f";
/** License #1. Registered at deploy; the fallback referrer for new licenses. */
export const FRANCHISE_ROOT_LICENSE_ADDRESS =
  (process.env.NEXT_PUBLIC_FRANCHISE_ROOT_LICENSE_ADDRESS as `0x${string}`) ||
  "0x268e01C3E70AA43aEa2B9879B6137Ca9d5A63405";

/** The deployer (ricoDeployer3). The only wallet the /admin page opens for. */
export const FRANCHISE_ADMIN_ADDRESS =
  (process.env.NEXT_PUBLIC_FRANCHISE_ADMIN_ADDRESS as `0x${string}`) ||
  "0x268e01C3E70AA43aEa2B9879B6137Ca9d5A63405";

export const franchiseHubContract = {
  address: FRANCHISE_HUB_ADDRESS,
  abi: FRANCHISE_HUB_ABI,
  chainId: FRANCHISE_CHAIN_ID,
} as const;

export const franchiseRoyaltyVaultContract = {
  address: FRANCHISE_ROYALTY_VAULT_ADDRESS,
  abi: FRANCHISE_ROYALTY_VAULT_ABI,
  chainId: FRANCHISE_CHAIN_ID,
} as const;

export const franchiseFarmingVaultContract = {
  address: FRANCHISE_FARMING_VAULT_ADDRESS,
  abi: FRANCHISE_FARMING_VAULT_ABI,
  chainId: FRANCHISE_CHAIN_ID,
} as const;

export const franchiseCareerVaultContract = {
  address: FRANCHISE_CAREER_VAULT_ADDRESS,
  abi: FRANCHISE_CAREER_VAULT_ABI,
  chainId: FRANCHISE_CHAIN_ID,
} as const;

export const franchiseMigratorContract = {
  address: FRANCHISE_MIGRATOR_ADDRESS,
  abi: FRANCHISE_MIGRATOR_ABI,
  chainId: FRANCHISE_CHAIN_ID,
} as const;

// Plain ERC20 with a fixed supply, so the standard ERC20 ABI covers it.
export const franchiseRicoTokenContract = {
  address: FRANCHISE_RICO_TOKEN_ADDRESS,
  abi: erc20Abi,
  chainId: FRANCHISE_CHAIN_ID,
} as const;
