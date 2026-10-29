'use client';

import { useTranslations } from 'next-intl';
import { MAIN_APP_URL, TELEGRAM_URL } from '@/lib/links';
import { Reveal } from './Section';

export function Community() {
  const t = useTranslations('TokenPage');

  return (
    <section id="community" className="theme-section mt-14 mb-10 scroll-mt-24">
      <Reveal>
        <div className="theme-panel p-6 text-center md:p-10">
          <p className="theme-kicker justify-center">{t('community.kicker')}</p>
          <h2 className="theme-section-title">{t('community.title')}</h2>
          <p className="theme-copy mx-auto mt-3 max-w-2xl text-sm md:text-base">
            {t('community.description')}
          </p>

          <div className="mx-auto mt-6 max-w-2xl rounded-2xl border border-[rgba(241,210,133,0.2)] bg-[rgba(241,210,133,0.05)] p-5 text-left">
            <p className="font-semibold text-rico-gold">{t('community.earnTitle')}</p>
            <p className="theme-copy mt-1 text-sm">{t('community.earnText')}</p>
          </div>

          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <a
              href={TELEGRAM_URL}
              target="_blank"
              rel="noreferrer"
              className="theme-button-primary px-6 py-3 text-xs uppercase tracking-[0.18em]"
            >
              {t('community.telegram')}
            </a>
            <a
              href={MAIN_APP_URL}
              className="theme-button-ghost px-6 py-3 text-xs uppercase tracking-[0.18em]"
            >
              {t('community.matrix')}
            </a>
          </div>

          <hr className="theme-divider my-8" />
          <p className="mx-auto max-w-3xl text-xs text-rico-muted">{t('disclaimer')}</p>
        </div>
      </Reveal>
    </section>
  );
}
