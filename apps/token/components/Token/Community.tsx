'use client';

import { useTranslations } from 'next-intl';
import { TELEGRAM_URL } from '@/lib/links';
import { Reveal } from './Section';
import { TelegramIcon } from './icons';

export function Community() {
  const t = useTranslations('TokenPage');

  return (
    <section id="community" className="scroll-mt-24 py-16 md:py-24">
      <Reveal>
        <div className="relative overflow-hidden rounded-3xl border border-white/10 bg-[#080c0a] px-6 py-14 text-center md:px-12 md:py-20">
          <div aria-hidden="true" className="absolute left-1/2 top-0 h-72 w-[40rem] -translate-x-1/2 rounded-full bg-emerald-500/25 blur-[100px]" />
          <div aria-hidden="true" className="tk-grid opacity-60" />
          <div className="relative">
            <p className="tk-kicker justify-center">{t('community.kicker')}</p>
            <h2 className="tk-display mx-auto mt-5 max-w-3xl text-4xl font-semibold leading-[1.02] text-white md:text-6xl">
              {t('community.title')}
            </h2>
            <p className="tk-display mt-6 text-6xl font-semibold md:text-8xl">
              <span className="tk-grad">20,000+</span>
            </p>
            <p className="tk-mono mt-3 text-[0.7rem] uppercase tracking-[0.2em] text-slate-500">{t('community.goal')}</p>
            <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-slate-400">{t('community.description')}</p>

            <div className="mx-auto mt-8 max-w-xl rounded-xl border border-[rgba(241,210,133,0.2)] bg-[rgba(241,210,133,0.05)] p-4 text-left">
              <p className="tk-display font-semibold text-[var(--tk-gold)]">{t('community.earnTitle')}</p>
              <p className="mt-1 text-sm text-slate-400">{t('community.earnText')}</p>
            </div>

            <a href={TELEGRAM_URL} target="_blank" rel="noreferrer" className="tk-btn tk-btn-primary mt-9 !min-h-14 !px-8 !text-base">
              <TelegramIcon className="h-5 w-5" />
              {t('community.telegram')}
            </a>
          </div>
        </div>
      </Reveal>
    </section>
  );
}
