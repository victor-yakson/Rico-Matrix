import type { Abi } from "viem";
import {
  CONTRACT_ADDRESS,
  RICO_MATRIX_V3_ABI,
  USDT_CONTRACT_ADDRESS,
  USDT_ABI,
  SURVEY_CONTRACT_ADDRESS,
  SURVEY_ABI,
  VOTING_CONTRACT_ADDRESS,
  VOTING_ABI,
  LIBRARY_CONTRACT_ADDRESS,
  LIBRARY_ABI,
  RICO_STAKING_CONTRACT_ADDRESS,
  RICO_STAKING_ABI,
  RICO_TOKEN_V2_ADDRESS,
  TOKEN_MIGRATOR_ADDRESS,
  STAKING_MIGRATOR_ADDRESS,
  RICO_STAKING_V2_ADDRESS,
  RICO_REWARD_ENGINE_V2_ADDRESS,
} from "./constants";
import {
  TOKEN_MIGRATOR_ABI,
  STAKING_MIGRATOR_ABI,
  RICO_STAKING_V2_ABI,
  RICO_REWARD_ENGINE_V2_ABI,
} from "./upgradeAbi";

export const quantuMatrixContract = {
  address: CONTRACT_ADDRESS,
  abi: RICO_MATRIX_V3_ABI as unknown as Abi,
} as const;

export const usdtContract = {
  address: USDT_CONTRACT_ADDRESS,
  abi: USDT_ABI as unknown as Abi,
} as const;

export const surveyContract = {
  address: SURVEY_CONTRACT_ADDRESS,
  abi: SURVEY_ABI as unknown as Abi,
} as const;

export const votingContract = {
  address: VOTING_CONTRACT_ADDRESS,
  abi: VOTING_ABI as unknown as Abi,
} as const;

export const libraryContract = {
  address: LIBRARY_CONTRACT_ADDRESS,
  abi: LIBRARY_ABI as unknown as Abi,
} as const;

export const ricoStakingContract = {
  address: RICO_STAKING_CONTRACT_ADDRESS,
  abi: RICO_STAKING_ABI as unknown as Abi,
} as const;

// --- Token / staking / reward upgrade -------------------------------
//
// These read "" for their address until the deploy env vars are set. Callers
// must gate on IS_MIGRATION_LIVE / IS_STAKE_MIGRATION_LIVE / IS_REWARD_V2_LIVE
// before using them, rather than letting wagmi fire a read at an empty address.

// The new $RICO is a plain ERC20 with a fixed, unmintable supply, so the
// generic ERC20 ABI covers every call the apps make against it.
export const ricoTokenV2Contract = {
  address: RICO_TOKEN_V2_ADDRESS,
  abi: USDT_ABI as unknown as Abi,
} as const;

export const tokenMigratorContract = {
  address: TOKEN_MIGRATOR_ADDRESS,
  abi: TOKEN_MIGRATOR_ABI as unknown as Abi,
} as const;

export const stakingMigratorContract = {
  address: STAKING_MIGRATOR_ADDRESS,
  abi: STAKING_MIGRATOR_ABI as unknown as Abi,
} as const;

export const ricoStakingV2Contract = {
  address: RICO_STAKING_V2_ADDRESS,
  abi: RICO_STAKING_V2_ABI as unknown as Abi,
} as const;

export const ricoRewardEngineV2Contract = {
  address: RICO_REWARD_ENGINE_V2_ADDRESS,
  abi: RICO_REWARD_ENGINE_V2_ABI as unknown as Abi,
} as const;
