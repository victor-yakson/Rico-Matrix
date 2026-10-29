'use client';

import { useTranslations } from 'next-intl';
import { Reveal, SectionHeading } from './Section';

type Phase = { name: string; status: string; text: string };

export function Roadmap() {
  const t = useTranslations('TokenPage.roadmap');
  const phases = t.raw('phases') as Phase[];
  const tools = t.raw('tools') as string[];

  return (
    <section id="roadmap" className="theme-section mt-14 scroll-mt-24">
      <SectionHeading kicker={t('kicker')} title={t('title')} />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {phases.map((phase, index) => {
          const live = index === 0;
          return (
            <Reveal key={phase.name} delay={index * 0.06}>
              <div
                className={`theme-card flex h-full flex-col p-6 ${
                  live ? 'border-emerald-500/40' : ''
                }`}
              >
                <span
                  className={`self-start rounded-full border px-2.5 py-0.5 text-[0.62rem] font-semibold uppercase tracking-[0.16em] ${
                    live
                      ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                      : 'border-white/10 bg-white/4 text-rico-muted'
                  }`}
                >
                  {phase.status}
                </span>
                <h3 className="mt-3 text-base font-semibold text-rico-text">{phase.name}</h3>
                <p className="theme-copy mt-2 text-sm">{phase.text}</p>
              </div>
            </Reveal>
          );
        })}
      </div>

      <h3 className="mt-10 mb-3 text-lg font-semibold text-rico-text">{t('toolsTitle')}</h3>
      <ul className="flex flex-wrap gap-2">
        {tools.map((tool) => (
          <li
            key={tool}
            className="theme-chip theme-chip--gold"
          >
            {tool}
          </li>
        ))}
      </ul>
    </section>
  );
}
