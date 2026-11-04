'use client';

import { useTranslations } from 'next-intl';
import { Reveal, SectionHeading, SpotCard } from './Section';
import { CheckIcon } from './icons';

type Item = { title: string; text: string };

export function Security() {
  const t = useTranslations('TokenPage.security');
  const items = t.raw('items') as Item[];

  return (
    <section id="security" className="scroll-mt-24 py-12 md:py-24">
      <SectionHeading kicker={t('kicker')} title={t('title')} />
      <div className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 [scrollbar-width:none] sm:mx-0 sm:grid sm:overflow-visible sm:px-0 sm:pb-0 sm:grid-cols-2 lg:grid-cols-3 md:gap-4">
        {items.map((item, index) => (
          <Reveal className="w-[80%] shrink-0 snap-start sm:w-auto" key={item.title} delay={index * 0.04}>
            <SpotCard className="h-full p-6">
              <span className="flex h-9 w-9 items-center justify-center rounded-full border border-emerald-400/40 bg-emerald-400/10 text-[var(--tk-em)]">
                <CheckIcon className="h-4 w-4" />
              </span>
              <h3 className="tk-display mt-5 text-lg font-semibold text-white">{item.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-400">{item.text}</p>
            </SpotCard>
          </Reveal>
        ))}
      </div>
    </section>
  );
}
