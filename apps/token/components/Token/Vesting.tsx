'use client';

import { motion, useReducedMotion } from 'framer-motion';
import { useTranslations } from 'next-intl';
import { Reveal, SectionHeading, SpotCard } from './Section';

type Step = { title: string; text: string };

// Team allocation releases over 40 quarters; the first two are the 6-month lock.
const QUARTERS = 40;
const LOCKED_QUARTERS = 2;

export function Vesting() {
  const t = useTranslations('TokenPage.vesting');
  const reduce = useReducedMotion();
  const points = t.raw('team.points') as string[];
  const steps = t.raw('seed.steps') as Step[];

  return (
    <section id="vesting" className="scroll-mt-24 py-12 md:py-24">
      <SectionHeading kicker={t('kicker')} title={t('title')} />

      <div className="grid gap-4 lg:grid-cols-[1.15fr_0.85fr]">
        <Reveal>
          <SpotCard className="h-full p-6 md:p-8">
            <h3 className="tk-display text-xl font-semibold text-white">{t('team.title')}</h3>
            <div className="mt-5 flex items-end gap-3">
              <span className="tk-display tk-grad text-8xl font-semibold leading-[0.8]">{t('team.big')}</span>
              <span className="tk-display pb-1 text-2xl text-white">{t('team.bigLabel')}</span>
            </div>
            <p className="tk-mono mt-4 text-[0.66rem] uppercase tracking-[0.16em] text-slate-500">{t('team.meta')}</p>

            <div className="mt-6 grid grid-cols-10 gap-1.5">
              {Array.from({ length: QUARTERS }, (_, i) => (
                <motion.span
                  key={i}
                  initial={reduce ? false : { opacity: 0, scale: 0.6 }}
                  whileInView={{ opacity: 1, scale: 1 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.3, delay: i * 0.015 }}
                  className={`aspect-square rounded-[5px] ${
                    i < LOCKED_QUARTERS
                      ? 'border border-dashed border-[var(--tk-gold)]/60 bg-[var(--tk-gold)]/10'
                      : 'bg-gradient-to-br from-emerald-400/70 to-emerald-700/70'
                  }`}
                />
              ))}
            </div>
            <div className="tk-mono mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-[0.62rem] uppercase tracking-[0.12em] text-slate-500">
              <span className="flex items-center gap-2">
                <i className="inline-block h-2.5 w-2.5 rounded-[3px] border border-dashed border-[var(--tk-gold)]/70 bg-[var(--tk-gold)]/10" />
                {t('team.locked')}
              </span>
              <span className="flex items-center gap-2">
                <i className="inline-block h-2.5 w-2.5 rounded-[3px] bg-emerald-500/80" />
                {t('team.released')}
              </span>
              <span>{t('team.gridLabel')}</span>
            </div>

            <ul className="mt-6 space-y-2.5 text-sm text-slate-400">
              {points.map((point) => (
                <li key={point} className="flex gap-3">
                  <span aria-hidden="true" className="mt-2 h-1 w-1 shrink-0 rounded-full bg-[var(--tk-gold)]" />
                  {point}
                </li>
              ))}
            </ul>
          </SpotCard>
        </Reveal>

        <Reveal delay={0.08}>
          <SpotCard className="h-full p-6 md:p-8">
            <h3 className="tk-display text-xl font-semibold text-white">{t('seed.title')}</h3>
            <p className="tk-mono mt-2 text-xs text-[var(--tk-gold)]">{t('seed.amount')}</p>
            <ol className="relative mt-7 space-y-6 border-l border-white/10 pl-7">
              {steps.map((step, index) => (
                <li key={step.title} className="relative">
                  <span className="tk-mono absolute -left-[2.45rem] flex h-7 w-7 items-center justify-center rounded-full border border-emerald-400/40 bg-[#07100c] text-xs text-[var(--tk-em)]">
                    {index + 1}
                  </span>
                  <p className="tk-display font-semibold text-white">{step.title}</p>
                  <p className="mt-1 text-sm leading-relaxed text-slate-400">{step.text}</p>
                </li>
              ))}
            </ol>
          </SpotCard>
        </Reveal>
      </div>
    </section>
  );
}
