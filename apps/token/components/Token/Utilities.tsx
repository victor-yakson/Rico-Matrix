'use client';

import { useTranslations } from 'next-intl';
import { Reveal, SectionHeading, SoonBadge, SpotCard } from './Section';
import { BookIcon, BotIcon, FlameIcon, GasIcon, LockIcon, VoteIcon } from './icons';

type Item = { title: string; description: string; badge?: string };

const ICONS = [GasIcon, FlameIcon, LockIcon, BotIcon, VoteIcon, BookIcon];

export function Utilities() {
  const t = useTranslations('TokenPage.utilities');
  const items = t.raw('items') as Item[];

  return (
    <section id="utility" className="scroll-mt-24 py-12 md:py-24">
      <SectionHeading kicker={t('kicker')} title={t('title')} />
      <div className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 [scrollbar-width:none] sm:mx-0 sm:grid sm:overflow-visible sm:px-0 sm:pb-0 sm:grid-cols-2 lg:grid-cols-3 md:gap-4">
        {items.map((item, index) => {
          const Icon = ICONS[index] ?? GasIcon;
          return (
            <Reveal className="w-[80%] shrink-0 snap-start sm:w-auto" key={item.title} delay={index * 0.05}>
              <SpotCard className="group h-full p-6">
                <div className="flex items-start justify-between">
                  <span className="flex h-12 w-12 items-center justify-center rounded-xl border border-[rgba(241,210,133,0.25)] bg-[rgba(241,210,133,0.07)] text-[var(--tk-gold)] transition group-hover:scale-105 group-hover:bg-[rgba(241,210,133,0.14)]">
                    <Icon className="h-5 w-5" />
                  </span>
                  {item.badge ? (
                    <SoonBadge>{item.badge}</SoonBadge>
                  ) : (
                    <span className="tk-mono text-xs text-slate-600">{String(index + 1).padStart(2, '0')}</span>
                  )}
                </div>
                <h3 className="tk-display mt-6 text-xl font-semibold text-white">{item.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-400">{item.description}</p>
              </SpotCard>
            </Reveal>
          );
        })}
      </div>
    </section>
  );
}
