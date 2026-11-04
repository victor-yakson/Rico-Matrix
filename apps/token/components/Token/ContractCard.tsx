'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { BSCSCAN_URL, RICO_TOKEN_ADDRESS } from '@/lib/links';
import { Reveal, SectionHeading, SpotCard } from './Section';
import { ArrowUpRightIcon, CheckIcon, CopyIcon } from './icons';

type Fact = { label: string; value: string };

export function ContractCard() {
  const t = useTranslations('TokenPage.contract');
  const [copied, setCopied] = useState(false);
  const facts = t.raw('facts') as Fact[];

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(RICO_TOKEN_ADDRESS);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API unavailable — the address is still selectable/visible.
    }
  };

  return (
    <section id="contract" className="scroll-mt-24 py-12 md:py-24">
      <SectionHeading kicker={t('kicker')} title={t('title')} description={t('description')} />

      <Reveal>
        <SpotCard className="p-5 md:p-7">
          <p className="tk-mono text-[0.68rem] uppercase tracking-[0.18em] text-slate-500">{t('addressLabel')}</p>
          <div className="mt-3 flex flex-col gap-3 md:flex-row md:items-center">
            <code className="tk-mono min-w-0 flex-1 break-all rounded-xl border border-white/[0.08] bg-black/40 px-4 py-3.5 text-sm text-[var(--tk-gold)] md:text-base">
              {RICO_TOKEN_ADDRESS}
            </code>
            <div className="flex gap-2">
              <button type="button" onClick={handleCopy} className="tk-btn tk-btn-ghost flex-1 md:flex-none">
                {copied ? <CheckIcon className="h-4 w-4 text-[var(--tk-em)]" /> : <CopyIcon className="h-4 w-4" />}
                {copied ? t('copied') : t('copy')}
              </button>
              <a href={BSCSCAN_URL} target="_blank" rel="noreferrer" className="tk-btn tk-btn-ghost flex-1 md:flex-none">
                {t('viewOnBscScan')}
                <ArrowUpRightIcon className="h-4 w-4" />
              </a>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
            {facts.map((fact) => (
              <div key={fact.label} className="rounded-xl border border-white/[0.06] bg-white/[0.025] p-4">
                <p className="tk-mono text-[0.64rem] uppercase tracking-[0.16em] text-slate-500">{fact.label}</p>
                <p className="tk-display mt-2 text-lg font-semibold text-white md:text-xl">{fact.value}</p>
              </div>
            ))}
          </div>

          <p className="mt-6 flex items-start gap-3 text-sm text-slate-300">
            <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-400/15 text-[var(--tk-em)]">
              <CheckIcon className="h-3 w-3" />
            </span>
            {t('rule')}
          </p>
        </SpotCard>
      </Reveal>
    </section>
  );
}
