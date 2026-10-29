'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { RICO_TOKEN_V2_ADDRESS } from '@rico-matrix/contracts';
import { BSCSCAN_URL } from '@/lib/links';
import { Reveal, SectionHeading } from './Section';

type Fact = { label: string; value: string };

export function ContractCard() {
  const t = useTranslations('TokenPage.contract');
  const [copied, setCopied] = useState(false);
  const facts = t.raw('facts') as Fact[];

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(RICO_TOKEN_V2_ADDRESS);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard API unavailable — the address is still selectable/visible.
    }
  };

  return (
    <section id="contract" className="theme-section mt-10 scroll-mt-24">
      <SectionHeading
        kicker={t('kicker')}
        title={t('title')}
        description={t('description')}
      />
      <Reveal>
        <div className="theme-panel p-6 md:p-8">
          <p className="text-xs uppercase tracking-[0.16em] text-rico-muted">
            {t('addressLabel')}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <code className="theme-panel-soft min-w-0 flex-1 break-all rounded-xl px-4 py-3 text-sm text-rico-text sm:text-base">
              {RICO_TOKEN_V2_ADDRESS}
            </code>
            <button
              type="button"
              onClick={handleCopy}
              className="theme-button-secondary shrink-0 px-4 py-3 text-xs uppercase tracking-[0.16em]"
            >
              {copied ? t('copied') : t('copy')}
            </button>
            <a
              href={BSCSCAN_URL}
              target="_blank"
              rel="noreferrer"
              className="theme-button-ghost shrink-0 px-4 py-3 text-xs uppercase tracking-[0.16em]"
            >
              {t('viewOnBscScan')}
            </a>
          </div>

          <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
            {facts.map((fact) => (
              <div key={fact.label} className="theme-stat-panel p-4">
                <p className="text-xs uppercase tracking-[0.16em] text-rico-muted">
                  {fact.label}
                </p>
                <p className="mt-2 text-base font-semibold text-rico-gold sm:text-lg">
                  {fact.value}
                </p>
              </div>
            ))}
          </div>

          <p className="mt-6 border-l-2 border-emerald-500/60 pl-4 text-sm text-rico-text">
            {t('rule')}
          </p>
        </div>
      </Reveal>
    </section>
  );
}
