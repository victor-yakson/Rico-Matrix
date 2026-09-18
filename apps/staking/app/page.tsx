'use client';

import { IS_STAKING_V2_LIVE } from '@rico-matrix/contracts';

import { LegacyStakingPage } from '@/components/LegacyStaking/LegacyStakingPage';
import { StakingV2Page } from '@/components/Staking/StakingV2Page';

/**
 * Both pages use the position-card design. Until
 * NEXT_PUBLIC_RICO_STAKING_V2_ADDRESS is set this drives the current staking
 * contract (30/180/365-day plans); once it is set, the new 1/3/5-year
 * contract takes over.
 */
export default function StakingPage() {
  return IS_STAKING_V2_LIVE ? <StakingV2Page /> : <LegacyStakingPage />;
}
