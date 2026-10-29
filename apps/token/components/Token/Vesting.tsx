'use client';

import { useTranslations } from 'next-intl';
import { Reveal, SectionHeading } from './Section';

type Step = { title: string; text: string };

export function Vesting() {
  const t = useTranslations('TokenPage.vesting');
  const points = t.raw('team.points') as string[];
  const steps = t.raw('seed.steps') as Step[];

  return (
    <section id="vesting" className="theme-section mt-14 scroll-mt-24">
      <SectionHeading kicker={t('kicker')} title={t('title')} />

      <div className="grid gap-4 lg:grid-cols-2">
        <Reveal>
          <div className="theme-panel h-full p-6 md:p-8">
            <h3 className="text-lg font-semibold text-rico-text">{t('team.title')}</h3>
            <div className="mt-4 flex items-end gap-3">
              <span className="text-7xl font-semibold leading-none text-rico-gold">
                {t('team.big')}
              </span>
              <span className="pb-2 text-2xl text-rico-text">{t('team.bigLabel')}</span>
            </div>
            <p className="mt-3 text-xs uppercase tracking-[0.14em] text-rico-muted">
              {t('team.meta')}
            </p>
            <ul className="mt-5 space-y-3 text-sm text-rico-text">
              {points.map((point) => (
                <li key={point} className="flex gap-3">
                  <span aria-hidden="true" className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-rico-gold" />
                  <span className="theme-copy">{point}</span>
                </li>
              ))}
            </ul>
          </div>
        </Reveal>

        <Reveal delay={0.08}>
          <div className="theme-panel h-full p-6 md:p-8">
            <h3 className="text-lg font-semibold text-rico-text">{t('seed.title')}</h3>
            <p className="mt-1 text-sm font-semibold text-rico-gold">{t('seed.amount')}</p>
            <ol className="mt-5 space-y-4">
              {steps.map((step, index) => (
                <li key={step.title} className="flex gap-4">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-emerald-500/40 bg-emerald-500/10 text-sm font-semibold text-emerald-300">
                    {index + 1}
                  </span>
                  <div>
                    <p className="font-semibold text-rico-text">{step.title}</p>
                    <p className="theme-copy text-sm">{step.text}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
