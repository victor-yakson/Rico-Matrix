'use client';

import { useTranslations } from 'next-intl';
import { Reveal, SectionHeading } from './Section';
import { PlusIcon } from './icons';

type Item = { q: string; a: string };

export function Faq() {
  const t = useTranslations('TokenPage.faq');
  const items = t.raw('items') as Item[];

  return (
    <section id="faq" className="scroll-mt-24 py-16 md:py-24">
      <SectionHeading kicker={t('kicker')} title={t('title')} align="center" />
      <div className="mx-auto max-w-3xl divide-y divide-white/[0.08] overflow-hidden rounded-2xl border border-white/[0.08] bg-white/[0.02]">
        {items.map((item, index) => (
          <Reveal key={item.q} delay={index * 0.04}>
            <details className="tk-faq group">
              <summary className="flex items-center justify-between gap-4 px-5 py-5 md:px-6">
                <span className="tk-display text-base font-medium text-white md:text-lg">{item.q}</span>
                <PlusIcon className="tk-faq-icon h-5 w-5 shrink-0 text-[var(--tk-gold)] transition-transform duration-200" />
              </summary>
              <p className="px-5 pb-5 text-sm leading-relaxed text-slate-400 md:px-6">{item.a}</p>
            </details>
          </Reveal>
        ))}
      </div>
    </section>
  );
}
