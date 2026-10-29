'use client';

import { useTranslations } from 'next-intl';
import { TELEGRAM_URL } from '@/lib/links';
import { Reveal, SoonBadge } from './Section';

type Stream = { name: string; subtitle: string; points: string[] };
type Vault = { name: string; term: string; multiplier: string; shares: string };

export function StakingSoon() {
  const t = useTranslations('TokenPage.staking');
  const streams = t.raw('streams') as Stream[];
  const vaults = t.raw('vaults') as Vault[];

  return (
    <section id="staking" className="theme-section mt-14 scroll-mt-24">
      <div className="theme-panel relative overflow-hidden p-6 md:p-10">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -left-20 -bottom-24 h-72 w-72 rounded-full bg-[radial-gradient(circle,rgba(21,128,61,0.2),transparent_70%)]"
        />
        <div className="relative">
          <div className="flex flex-wrap items-center gap-3">
            <p className="theme-kicker !mb-0">{t('kicker')}</p>
            <SoonBadge>{t('badge')}</SoonBadge>
          </div>
          <h2 className="theme-section-title mt-3">{t('title')}</h2>
          <p className="theme-section-copy max-w-3xl">{t('description')}</p>

          <p className="mt-6 rounded-2xl border border-[rgba(241,210,133,0.22)] bg-[rgba(241,210,133,0.06)] px-5 py-4 text-sm font-semibold text-rico-gold md:text-base">
            {t('formula')}
          </p>

          <div className="mt-6 grid gap-4 md:grid-cols-2">
            {streams.map((stream) => (
              <div key={stream.name} className="theme-card p-6">
                <p className="text-lg font-semibold text-rico-text">{stream.name}</p>
                <p className="text-xs uppercase tracking-[0.14em] text-rico-muted">
                  {stream.subtitle}
                </p>
                <ul className="mt-4 space-y-2.5 text-sm">
                  {stream.points.map((point) => (
                    <li key={point} className="flex gap-3">
                      <span aria-hidden="true" className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
                      <span className="theme-copy">{point}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          <h3 className="mt-10 text-lg font-semibold text-rico-text">{t('vaultsTitle')}</h3>
          <p className="theme-copy mt-1 text-sm">{t('vaultsText')}</p>
          <div className="mt-4 grid gap-4 md:grid-cols-3">
            {vaults.map((vault, index) => (
              <Reveal key={vault.name} delay={index * 0.06}>
                <div className="theme-card h-full p-6 text-center">
                  <p className="text-xs font-semibold uppercase tracking-[0.2em] text-rico-gold">
                    {vault.name}
                  </p>
                  <p className="text-xs text-rico-muted">{vault.term}</p>
                  <p className="mt-3 text-4xl font-semibold text-rico-text">
                    {vault.multiplier}
                  </p>
                  <p className="mt-2 text-sm text-rico-muted">{vault.shares}</p>
                </div>
              </Reveal>
            ))}
          </div>
          <p className="mt-4 text-sm text-rico-muted">{t('logic')}</p>

          <div className="mt-8 flex flex-wrap gap-3">
            <button
              type="button"
              disabled
              aria-disabled="true"
              className="theme-button-primary cursor-not-allowed px-5 py-3 text-xs uppercase tracking-[0.18em] opacity-50"
            >
              {t('disabled')}
            </button>
            <a
              href={TELEGRAM_URL}
              target="_blank"
              rel="noreferrer"
              className="theme-button-ghost px-5 py-3 text-xs uppercase tracking-[0.18em]"
            >
              {t('notify')}
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
