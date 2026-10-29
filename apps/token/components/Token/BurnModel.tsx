'use client';

import { useTranslations } from 'next-intl';
import { Reveal, SectionHeading } from './Section';

type Tier = { name: string; gas: string; fee: string; keep: string; example: string };

export function BurnModel() {
  const t = useTranslations('TokenPage.burn');
  const tiers = t.raw('tiers') as Tier[];

  return (
    <section id="burn" className="theme-section mt-14 scroll-mt-24">
      <SectionHeading
        kicker={t('kicker')}
        title={t('title')}
        description={t('description')}
      />

      <Reveal>
        <div className="theme-panel p-6 md:p-8">
          <p className="text-xs uppercase tracking-[0.16em] text-rico-muted">
            {t('formulaLabel')}
          </p>
          <p className="mt-2 text-lg font-semibold text-rico-gold md:text-2xl">
            = {t('formula')}
          </p>
          <p className="theme-copy mt-3 text-sm">{t('currencies')}</p>
        </div>
      </Reveal>

      <h3 className="mt-10 mb-4 text-lg font-semibold text-rico-text">
        {t('tiersTitle')}
      </h3>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {tiers.map((tier, index) => (
          <Reveal key={tier.name} delay={index * 0.05}>
            <div className="theme-card flex h-full flex-col p-6">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-rico-gold">
                {tier.name}
              </p>
              <p className="mt-2 text-3xl font-semibold text-rico-text">
                {tier.gas}
                <span className="ml-2 text-sm font-normal text-rico-muted">gas</span>
              </p>
              <dl className="mt-4 space-y-1.5 text-sm">
                <div className="flex justify-between">
                  <dt className="text-rico-muted">{t('feeLabel')}</dt>
                  <dd className="text-rico-text">{tier.fee}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-rico-muted">{t('keepLabel')}</dt>
                  <dd className="font-semibold text-emerald-400">{tier.keep}</dd>
                </div>
              </dl>
              <div className="mt-4 border-t border-white/8 pt-3">
                <p className="text-[0.68rem] uppercase tracking-[0.14em] text-rico-muted">
                  {t('exampleLabel')}
                </p>
                <p className="mt-1 text-sm text-rico-gold">{tier.example}</p>
              </div>
            </div>
          </Reveal>
        ))}
      </div>
      <p className="mt-3 text-xs text-rico-muted">{t('footnote')}</p>

      <Reveal className="mt-8">
        <div className="theme-panel-soft rounded-2xl border border-emerald-500/20 p-6">
          <h3 className="text-lg font-semibold text-rico-text">{t('fairTitle')}</h3>
          <p className="theme-copy mt-2 text-sm">{t('fairText')}</p>
        </div>
      </Reveal>
    </section>
  );
}
