'use client';

import { useTranslations } from 'next-intl';
import { Reveal, SectionHeading } from './Section';

type Item = { title: string; text: string };

export function Security() {
  const t = useTranslations('TokenPage.security');
  const items = t.raw('items') as Item[];

  return (
    <section id="security" className="theme-section mt-14 scroll-mt-24">
      <SectionHeading kicker={t('kicker')} title={t('title')} />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((item, index) => (
          <Reveal key={item.title} delay={index * 0.04}>
            <div className="theme-card h-full p-6">
              <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-full border border-emerald-500/40 bg-emerald-500/10 text-emerald-300">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-4 w-4" aria-hidden="true">
                  <path d="m5 12.5 4.5 4.5L19 7.5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </div>
              <h3 className="font-semibold text-rico-text">{item.title}</h3>
              <p className="theme-copy mt-1.5 text-sm">{item.text}</p>
            </div>
          </Reveal>
        ))}
      </div>
    </section>
  );
}
