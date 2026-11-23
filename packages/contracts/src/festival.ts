import { FESTIVAL_PROMO_ABI } from "./festivalAbi";
import { FRANCHISE_CHAIN_ID } from "./franchise";

/**
 * The Festival Promo contract (contracts/festival). Unset until the owner deploys it: the /festival page then
 * tracks referrals straight from the franchise hub and switches to on-chain claims once this is configured.
 */
const configured = process.env.NEXT_PUBLIC_FESTIVAL_PROMO_ADDRESS;
export const FESTIVAL_PROMO_ADDRESS: `0x${string}` | null =
  configured && /^0x[0-9a-fA-F]{40}$/.test(configured) ? (configured as `0x${string}`) : null;

export const festivalPromoContract = FESTIVAL_PROMO_ADDRESS
  ? ({ address: FESTIVAL_PROMO_ADDRESS, abi: FESTIVAL_PROMO_ABI, chainId: FRANCHISE_CHAIN_ID } as const)
  : null;
