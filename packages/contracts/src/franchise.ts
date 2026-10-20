import { erc20Abi } from "viem";
import {
  FRANCHISE_HUB_ABI,
  FRANCHISE_ROYALTY_VAULT_ABI,
  FRANCHISE_FARMING_VAULT_ABI,
  FRANCHISE_CAREER_VAULT_ABI,
  FRANCHISE_MIGRATOR_ABI,
  FRANCHISE_LENS_ABI,
} from "./franchiseAbi";

// RICO franchise suite on BNB Smart Chain (RoyaltyTradingHub + vaults).
// Single-chain: there are no spokes, so every read and write goes to chain 56.
// The v2.2 suite is not verified on BscScan; the admin page in apps/main is
// the way to call the owner functions.

export const FRANCHISE_CHAIN_ID = 56 as const;

export const FRANCHISE_HUB_ADDRESS =
  (process.env.NEXT_PUBLIC_FRANCHISE_HUB_ADDRESS as `0x${string}`) ||
  "0x3E004D73e51848176e8dDBFC8666Ca54b9863B48";
export const FRANCHISE_ROYALTY_VAULT_ADDRESS =
  (process.env.NEXT_PUBLIC_FRANCHISE_ROYALTY_VAULT_ADDRESS as `0x${string}`) ||
  "0x5Cf9c82c87121A61A0eCCFe1252CAe190aCEea1D";
export const FRANCHISE_FARMING_VAULT_ADDRESS =
  (process.env.NEXT_PUBLIC_FRANCHISE_FARMING_VAULT_ADDRESS as `0x${string}`) ||
  "0xff0D01551629039483318434105F45631010Bbc2";
export const FRANCHISE_CAREER_VAULT_ADDRESS =
  (process.env.NEXT_PUBLIC_FRANCHISE_CAREER_VAULT_ADDRESS as `0x${string}`) ||
  "0x7D37b9E51f5DC2f0DCB87741081F289B65ffc495";
/** Block the v2.2 suite was deployed at; the admin claims queue scans events from here. */
export const FRANCHISE_CAREER_VAULT_FROM_BLOCK = BigInt(
  process.env.NEXT_PUBLIC_FRANCHISE_CAREER_VAULT_FROM_BLOCK || "128449819",
);
export const FRANCHISE_MIGRATOR_ADDRESS =
  (process.env.NEXT_PUBLIC_FRANCHISE_MIGRATOR_ADDRESS as `0x${string}`) ||
  "0x194edeD0b679d536758FfDc23d72d15692848314";
export const FRANCHISE_RICO_TOKEN_ADDRESS =
  (process.env.NEXT_PUBLIC_FRANCHISE_RICO_TOKEN_ADDRESS as `0x${string}`) ||
  "0xCcA2feB0Daa949eA193B8d10aCD00440A43A68D7";
/** License #1. Registered at deploy; the last-resort referrer for new licenses. */
export const FRANCHISE_ROOT_LICENSE_ADDRESS =
  (process.env.NEXT_PUBLIC_FRANCHISE_ROOT_LICENSE_ADDRESS as `0x${string}`) ||
  "0x268e01C3E70AA43aEa2B9879B6137Ca9d5A63405";
/** Referrer used when a new user arrives without a (valid) referral link. Must hold a license. */
export const FRANCHISE_DEFAULT_REFERRER_ADDRESS =
  (process.env.NEXT_PUBLIC_FRANCHISE_DEFAULT_REFERRER_ADDRESS as `0x${string}`) ||
  "0xcBb42e6BB4F957aeC621DB1E1901a4a9d97cF676";

/** RoyaltyLens: read-only summaries (license summary, global stats). */
export const FRANCHISE_LENS_ADDRESS =
  (process.env.NEXT_PUBLIC_FRANCHISE_LENS_ADDRESS as `0x${string}`) ||
  "0xB5930833AB85A4B45Cc3262758b87De4453be01D";
export const IS_FRANCHISE_LENS_SET = !/^0x0{40}$/.test(FRANCHISE_LENS_ADDRESS);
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

export const franchiseLensContract = {
  address: FRANCHISE_LENS_ADDRESS,
  abi: FRANCHISE_LENS_ABI,
  chainId: FRANCHISE_CHAIN_ID,
} as const;

// Plain ERC20 with a fixed supply, so the standard ERC20 ABI covers it.
export const franchiseRicoTokenContract = {
  address: FRANCHISE_RICO_TOKEN_ADDRESS,
  abi: erc20Abi,
  chainId: FRANCHISE_CHAIN_ID,
} as const;
