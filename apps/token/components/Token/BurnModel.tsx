'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Reveal, SectionHeading, SpotCard } from './Section';
import { CoinsIcon, FlameIcon, GasIcon, SwapIcon } from './icons';

type Tier = { name: string; gas: string; fee: string; keep: string; example: string; users: string; fund: string };
type Step = { title: string; text: string };

const STEP_ICONS = [GasIcon, CoinsIcon, SwapIcon, FlameIcon];
const usd = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`;
const usdExact = (n: number) => `$${n.toLocaleString('en-US', { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })}`;
const gasNumber = (gas: string) => Number(gas.replace(/[^\d.]/g, ''));

function Flow({ steps }: { steps: Step[] }) {
  return (
    <ol className="relative grid gap-3 md:grid-cols-4 md:gap-0">
      {steps.map((step, i) => {
        const Icon = STEP_ICONS[i] ?? GasIcon;
        const last = i === steps.length - 1;
        return (
          <li key={step.title} className="relative md:pr-6">
            <Reveal delay={i * 0.08}>
              <div className="relative">
                <div
                  className={`flex h-14 w-14 items-center justify-center rounded-2xl border ${
                    last
                      ? 'border-orange-400/40 bg-orange-400/10 text-orange-300 shadow-[0_0_40px_-6px_rgba(251,146,60,0.55)]'
                      : 'border-[rgba(241,210,133,0.25)] bg-[rgba(241,210,133,0.07)] text-[var(--tk-gold)]'
                  }`}
                >
                  <Icon className="h-6 w-6" />
                </div>
                {!last && (
                  <svg aria-hidden="true" className="absolute left-16 top-7 hidden h-1 w-[calc(100%-4rem)] overflow-visible md:block" viewBox="0 0 100 2" preserveAspectRatio="none">
                    <line x1="0" y1="1" x2="100" y2="1" stroke="rgba(241,210,133,0.45)" strokeWidth="2" className="tk-flow" vectorEffect="non-scaling-stroke" />
                  </svg>
                )}
              </div>
              <p className="tk-mono mt-4 text-[0.64rem] uppercase tracking-[0.18em] text-slate-500">0{i + 1}</p>
              <h3 className="tk-display mt-1 text-lg font-semibold text-white">{step.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-400">{step.text}</p>
            </Reveal>
          </li>
        );
      })}
    </ol>
  );
}

function Calculator({ tiers }: { tiers: Tier[] }) {
  const t = useTranslations('TokenPage.burn');
  const [tier, setTier] = useState(1);
  const [users, setUsers] = useState(3000);
  const gas = gasNumber(tiers[tier].gas);
  const deposited = users * gas;
  const burn = deposited * 0.25;

  return (
    <SpotCard className="p-5 md:p-8">
      <div className="grid gap-8 lg:grid-cols-[1fr_0.9fr] lg:gap-12">
        <div>
          <h3 className="tk-display text-2xl font-semibold text-white">{t('calc.title')}</h3>
          <p className="mt-2 text-sm text-slate-400">{t('calc.text')}</p>

          <p className="tk-mono mt-7 text-[0.66rem] uppercase tracking-[0.18em] text-slate-500">{t('calc.tier')}</p>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {tiers.map((item, i) => (
              <button
                key={item.name}
                type="button"
                onClick={() => setTier(i)}
                aria-pressed={tier === i}
                className={`rounded-xl border px-3 py-3 text-left transition ${
                  tier === i
                    ? 'border-[rgba(241,210,133,0.6)] bg-[rgba(241,210,133,0.1)]'
                    : 'border-white/[0.08] bg-white/[0.03] hover:border-white/20'
                }`}
              >
                <span className="tk-mono block text-[0.62rem] uppercase tracking-[0.14em] text-slate-400">{item.name}</span>
                <span className="tk-display mt-1 block text-lg font-semibold text-white">{item.gas}</span>
              </button>
            ))}
          </div>

          <div className="mt-7 flex items-baseline justify-between">
            <label htmlFor="tk-users" className="tk-mono text-[0.66rem] uppercase tracking-[0.18em] text-slate-500">
              {t('calc.users')}
            </label>
            <span className="tk-display text-2xl font-semibold text-white">{users.toLocaleString('en-US')}</span>
          </div>
          <input
            id="tk-users"
            type="range"
            min={100}
            max={10000}
            step={100}
            value={users}
            onChange={(e) => setUsers(Number(e.target.value))}
            className="tk-range mt-4"
          />
          <div className="tk-mono mt-2 flex justify-between text-[0.62rem] text-slate-600">
            <span>100</span>
            <span>10,000</span>
          </div>
        </div>

        <div className="relative overflow-hidden rounded-2xl border border-orange-400/20 bg-gradient-to-b from-orange-400/[0.09] to-transparent p-6">
          <div aria-hidden="true" className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-orange-500/20 blur-3xl" />
          <p className="tk-mono relative text-[0.66rem] uppercase tracking-[0.18em] text-slate-400">{t('calc.deposited')}</p>
          <p className="tk-display relative mt-1 text-2xl font-semibold text-slate-200">{usd(deposited)}</p>
          <div className="relative my-5 flex items-center gap-3 text-xs text-slate-500">
            <span className="h-px flex-1 bg-white/10" />× 25%<span className="h-px flex-1 bg-white/10" />
          </div>
          <p className="tk-mono relative text-[0.66rem] uppercase tracking-[0.18em] text-orange-300">{t('calc.result')}</p>
          <p className="tk-display relative mt-1 flex items-center gap-3 text-4xl font-semibold text-white sm:text-5xl">
            <FlameIcon className="h-8 w-8 text-orange-400" />
            {usd(burn)}
          </p>
          <p className="relative mt-5 text-xs text-slate-500">{t('calc.note')}</p>
        </div>
      </div>
    </SpotCard>
  );
}

export function BurnModel() {
  const t = useTranslations('TokenPage.burn');
  const tiers = t.raw('tiers') as Tier[];
  const flow = t.raw('flow') as Step[];

  return (
    <section id="burn" className="scroll-mt-24 py-12 md:py-24">
      <SectionHeading kicker={t('kicker')} title={t('title')} description={t('description')} />

      <Reveal className="mb-10 rounded-2xl border border-white/[0.08] bg-black/30 p-5 md:p-6">
        <p className="tk-mono text-[0.66rem] uppercase tracking-[0.18em] text-slate-500">{t('formulaLabel')}</p>
        <p className="tk-mono mt-2 text-base text-[var(--tk-gold)] md:text-lg">= {t('formula')}</p>
      </Reveal>

      <Flow steps={flow} />

      <div className="mt-14">
        <Calculator tiers={tiers} />
      </div>

      <div className="mb-5 mt-10 max-w-2xl md:mt-14">
        <h3 className="tk-display text-2xl font-semibold text-white">{t('tiersTitle')}</h3>
        <p className="mt-2 text-sm text-slate-400">{t('tiersText')}</p>
      </div>
      <div className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 [scrollbar-width:none] sm:mx-0 sm:grid sm:overflow-visible sm:px-0 sm:pb-0 sm:grid-cols-2 lg:grid-cols-4 md:gap-4">
        {tiers.map((tier, index) => {
          const burnEach = gasNumber(tier.gas) * 0.25;
          return (
            <Reveal className="w-[80%] shrink-0 snap-start sm:w-auto" key={tier.name} delay={index * 0.05}>
              <SpotCard className="flex h-full flex-col p-5">
                <div className="flex items-center justify-between">
                  <p className="tk-mono text-[0.66rem] uppercase tracking-[0.2em] text-[var(--tk-gold)]">{tier.name}</p>
                  <FlameIcon className="h-4 w-4 text-orange-400" />
                </div>

                <p className="tk-mono mt-5 text-[0.62rem] uppercase tracking-[0.16em] text-slate-500">{t('depositLabel')}</p>
                <p className="tk-display text-2xl font-semibold text-slate-200">{tier.gas}</p>

                {/* 25% of the deposit goes to buyback & burn */}
                <div className="mt-4">
                  <div className="flex h-2 overflow-hidden rounded-full bg-white/[0.07]">
                    <span className="h-full w-1/4 rounded-full bg-gradient-to-r from-orange-500 to-amber-300" />
                  </div>
                  <p className="tk-mono mt-2 text-[0.62rem] uppercase tracking-[0.14em] text-orange-300">{t('shareLabel')}</p>
                </div>

                <p className="tk-mono mt-5 text-[0.62rem] uppercase tracking-[0.16em] text-slate-500">{t('burnPerDeposit')}</p>
                <p className="tk-display mt-1 flex items-center gap-2 text-3xl font-semibold text-white">
                  <FlameIcon className="h-6 w-6 text-orange-400" />
                  {usdExact(burnEach)}
                </p>

                <div className="mt-5 border-t border-white/[0.08] pt-4">
                  <p className="tk-mono text-[0.6rem] uppercase tracking-[0.16em] text-slate-500">{t('cycleLabel')}</p>
                  <p className="mt-1 text-sm text-slate-300">
                    {tier.users} <span className="text-slate-600">→</span>{' '}
                    <span className="font-semibold text-orange-300">{tier.fund}</span>
                  </p>
                </div>

                <p className="tk-mono mt-auto pt-4 text-[0.6rem] text-slate-600">
                  {t('feeLabel')} {tier.fee} · {t('keepLabel')} {tier.keep}
                </p>
              </SpotCard>
            </Reveal>
          );
        })}
      </div>
      <p className="mt-3 text-xs text-slate-500">{t('footnote')}</p>

      <Reveal className="mt-6 rounded-2xl border border-emerald-400/20 bg-emerald-400/[0.05] p-5 md:p-6">
        <h3 className="tk-display text-lg font-semibold text-white">{t('fairTitle')}</h3>
        <p className="mt-1.5 text-sm leading-relaxed text-slate-400">{t('fairText')}</p>
      </Reveal>
    </section>
  );
}
