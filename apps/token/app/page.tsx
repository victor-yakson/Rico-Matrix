import { Header } from '@/components/Navigation/AppHeader';
import { Hero } from '@/components/Token/Hero';
import { ContractCard } from '@/components/Token/ContractCard';
import { Utilities } from '@/components/Token/Utilities';
import { BurnModel } from '@/components/Token/BurnModel';
import { Tokenomics } from '@/components/Token/Tokenomics';
import { Vesting } from '@/components/Token/Vesting';
import { StakingSoon } from '@/components/Token/StakingSoon';
import { Roadmap } from '@/components/Token/Roadmap';
import { Security } from '@/components/Token/Security';
import { Community } from '@/components/Token/Community';

export default function TokenPage() {
  return (
    <>
      <Header />
      <div className="theme-shell theme-page-shell">
        <div className="theme-container px-4 sm:px-6 lg:px-8">
          <Hero />
          <ContractCard />
          <Utilities />
          <BurnModel />
          <Tokenomics />
          <Vesting />
          <StakingSoon />
          <Roadmap />
          <Security />
          <Community />
        </div>
      </div>
    </>
  );
}
