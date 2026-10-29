'use client';

import { useTranslations } from 'next-intl';
import { Reveal, SectionHeading, SoonBadge } from './Section';

type Item = { title: string; description: string; badge?: string };

export function Utilities() {
  const t = useTranslations('TokenPage.utilities');
  const items = t.raw('items') as Item[];

  return (
    <section id="utility" className="theme-section mt-14 scroll-mt-24">
      <SectionHeading kicker={t('kicker')} title={t('title')} />
      <div className="theme-grid-cards grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((item, index) => (
          <Reveal key={item.title} delay={index * 0.05}>
            <div className="theme-card flex h-full flex-col gap-3 p-6">
              <div className="flex items-center justify-between">
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl border border-[rgba(241,210,133,0.24)] bg-[rgba(241,210,133,0.08)] text-sm font-semibold text-rico-gold">
                  {String(index + 1).padStart(2, '0')}
                </span>
                {item.badge && <SoonBadge>{item.badge}</SoonBadge>}
              </div>
              <h3 className="text-lg font-semibold text-rico-text">{item.title}</h3>
              <p className="theme-copy text-sm">{item.description}</p>
            </div>
          </Reveal>
        ))}
      </div>
    </section>
  );
}
