import { Header } from '@/components/Navigation/AppHeader';
import { Hero } from '@/components/Token/Hero';
import { Ticker } from '@/components/Token/Ticker';
import { ContractCard } from '@/components/Token/ContractCard';
import { Utilities } from '@/components/Token/Utilities';
import { BurnModel } from '@/components/Token/BurnModel';
import { Tokenomics } from '@/components/Token/Tokenomics';
import { Vesting } from '@/components/Token/Vesting';
import { StakingSoon } from '@/components/Token/StakingSoon';
import { Roadmap } from '@/components/Token/Roadmap';
import { Security } from '@/components/Token/Security';
import { Faq } from '@/components/Token/Faq';
import { Community } from '@/components/Token/Community';
import { Footer } from '@/components/Token/Footer';

export default function TokenPage() {
  return (
    <>
      <Header />
      <div className="relative overflow-x-clip">
        <div aria-hidden="true" className="tk-aurora" />
        <div aria-hidden="true" className="tk-grid" style={{ height: 900, bottom: 'auto' }} />
        <main className="relative mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8">
          <Hero />
          <Ticker />
          <ContractCard />
          <Utilities />
          <BurnModel />
          <Tokenomics />
          <Vesting />
          <StakingSoon />
          <Roadmap />
          <Security />
          <Faq />
          <Community />
          <Footer />
        </main>
      </div>
    </>
  );
}
