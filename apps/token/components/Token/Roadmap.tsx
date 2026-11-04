'use client';

import { useTranslations } from 'next-intl';
import { Reveal, SectionHeading } from './Section';

type Phase = { name: string; status: string; text: string };

export function Roadmap() {
  const t = useTranslations('TokenPage.roadmap');
  const phases = t.raw('phases') as Phase[];
  const tools = t.raw('tools') as string[];

  return (
    <section id="roadmap" className="scroll-mt-24 py-12 md:py-24">
      <SectionHeading kicker={t('kicker')} title={t('title')} />

      <ol className="relative grid gap-8 md:grid-cols-4 md:gap-6">
        <span aria-hidden="true" className="absolute left-[11px] top-3 bottom-3 w-px bg-gradient-to-b from-emerald-400/60 via-white/10 to-transparent md:left-3 md:right-3 md:top-[11px] md:bottom-auto md:h-px md:w-auto md:bg-gradient-to-r" />
        {phases.map((phase, index) => {
          const live = index === 0;
          return (
            <li key={phase.name} className="relative pl-9 md:pl-0 md:pt-9">
              <span
                className={`absolute left-0 top-1 flex h-6 w-6 items-center justify-center rounded-full border md:top-0 ${
                  live ? 'border-emerald-400 bg-emerald-400/20 shadow-[0_0_24px_rgba(52,211,153,0.7)]' : 'border-white/20 bg-[#07090c]'
                }`}
              >
                <span className={`h-2 w-2 rounded-full ${live ? 'tk-live-dot !h-2 !w-2' : 'bg-white/30'}`} />
              </span>
              <Reveal delay={index * 0.07}>
                <span
                  className={`tk-mono rounded-full border px-2.5 py-0.5 text-[0.6rem] uppercase tracking-[0.16em] ${
                    live ? 'border-emerald-400/40 bg-emerald-400/10 text-emerald-300' : 'border-white/10 text-slate-500'
                  }`}
                >
                  {phase.status}
                </span>
                <h3 className="tk-display mt-3 text-lg font-semibold leading-snug text-white">{phase.name}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-400">{phase.text}</p>
              </Reveal>
            </li>
          );
        })}
      </ol>

      <h3 className="tk-display mb-4 mt-10 text-xl md:mt-14 font-semibold text-white">{t('toolsTitle')}</h3>
      <ul className="flex flex-wrap gap-2">
        {tools.map((tool) => (
          <li key={tool} className="tk-chip">
            {tool}
          </li>
        ))}
      </ul>
    </section>
  );
}
