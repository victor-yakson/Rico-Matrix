'use client';

import { useState } from 'react';
import { Header } from '@/components/Navigation/AppHeader';
import { useTranslations } from 'next-intl';
import { motion } from 'framer-motion';
import { RICO_TOKEN_V2_ADDRESS } from '@rico-matrix/contracts';

const WHITEPAPER_URL = 'https://rico-token.gitbook.io/rico';
const BSCSCAN_URL = `https://bscscan.com/token/${RICO_TOKEN_V2_ADDRESS}`;
const MAIN_APP_URL =
  process.env.NEXT_PUBLIC_MAIN_APP_URL || 'https://matrix.ricomatrix.com';
const STAKING_APP_URL =
  process.env.NEXT_PUBLIC_STAKING_APP_URL || 'https://stake.ricomatrix.com';

type EarnCard = { icon: string; title: string; description: string; cta: string };

const EARN_ICONS = [
  <svg key="book" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="h-6 w-6">
    <path d="M4 5.5c2-1 4.5-1 7 0v13c-2.5-1-5-1-7 0v-13Z" strokeLinejoin="round" />
    <path d="M20 5.5c-2-1-4.5-1-7 0v13c2.5-1 5-1 7 0v-13Z" strokeLinejoin="round" />
  </svg>,
  <svg key="gift" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="h-6 w-6">
    <rect x="4" y="9" width="16" height="11" rx="1.5" strokeLinejoin="round" />
    <path d="M4 9h16M12 9v11" strokeLinecap="round" />
    <path d="M12 9c-1-3-3.5-4-5-3s-.5 3 5 3ZM12 9c1-3 3.5-4 5-3s.5 3-5 3Z" strokeLinejoin="round" />
  </svg>,
  <svg key="lock" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="h-6 w-6">
    <rect x="5" y="10.5" width="14" height="9.5" rx="2.5" strokeLinejoin="round" />
    <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" strokeLinecap="round" />
    <circle cx="12" cy="15" r="1.3" fill="currentColor" stroke="none" />
  </svg>,
];

function ContractCard() {
  const t = useTranslations('TokenPage.contract');
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(RICO_TOKEN_V2_ADDRESS);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard API unavailable — the address is still selectable/visible.
    }
  };

  const facts: Array<[string, string]> = [
    [t('factsSupply'), t('factsSupplyValue')],
    [t('factsOwnership'), t('factsOwnershipValue')],
    [t('factsStandard'), t('factsStandardValue')],
  ];

  return (
    <section className="theme-section mt-6">
      <div className="mb-4 max-w-2xl">
        <p className="theme-kicker">{t('kicker')}</p>
        <h2 className="theme-section-title">{t('title')}</h2>
        <p className="theme-section-copy">{t('description')}</p>
      </div>

      <div className="theme-panel p-6 md:p-8">
        <p className="text-xs uppercase tracking-[0.16em] text-rico-muted">
          {t('addressLabel')}
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <code className="theme-panel-soft flex-1 min-w-0 truncate rounded-xl px-4 py-3 text-sm text-rico-text sm:text-base">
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

        <div className="mt-6 grid gap-4 sm:grid-cols-3">
          {facts.map(([label, value]) => (
            <div key={label} className="theme-stat-panel p-4">
              <p className="text-xs uppercase tracking-[0.16em] text-rico-muted">
                {label}
              </p>
              <p className="mt-2 text-lg font-semibold text-rico-gold">
                {value}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export default function TokenPage() {
  const t = useTranslations('TokenPage');

  const earnCards = t.raw('earn.cards') as EarnCard[];
  const earnLinks = [
    `${MAIN_APP_URL}/chapters`,
    `${MAIN_APP_URL}/rewards`,
    STAKING_APP_URL,
  ];

  return (
    <>
      <Header />
      <div className="theme-shell theme-page-shell">
        <div className="theme-container px-4 sm:px-6 lg:px-8">
          <motion.section
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
            className="theme-panel p-6 md:p-8 lg:p-10"
          >
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="max-w-3xl">
                <p className="theme-kicker">{t('hero.kicker')}</p>
                <h1 className="theme-title theme-title-accent mt-3 md:text-5xl">
                  {t('hero.title')}
                </h1>
                <p className="theme-copy mt-3 text-sm md:text-base">
                  {t('hero.description')}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <a
                  href={WHITEPAPER_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="theme-button-ghost px-4 py-2 text-xs uppercase tracking-[0.18em]"
                >
                  {t('hero.whitepaper')}
                </a>
                <a
                  href={BSCSCAN_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="theme-button-secondary px-4 py-2 text-xs uppercase tracking-[0.18em]"
                >
                  {t('hero.viewContract')}
                </a>
              </div>
            </div>
          </motion.section>

          <ContractCard />

          <section className="theme-section mt-6">
            <div className="mb-4 max-w-2xl">
              <p className="theme-kicker">{t('earn.kicker')}</p>
              <h2 className="theme-section-title">{t('earn.title')}</h2>
              <p className="theme-section-copy">{t('earn.description')}</p>
            </div>
            <div className="theme-grid-cards mt-6 grid gap-4 md:grid-cols-3">
              {earnCards.map((card, index) => (
                <motion.div
                  key={card.title}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.35, delay: index * 0.05 }}
                  className="theme-card flex flex-col gap-3 p-6"
                >
                  <span className="flex h-11 w-11 items-center justify-center rounded-2xl border border-[rgba(241,210,133,0.24)] bg-[rgba(241,210,133,0.08)] text-rico-gold">
                    {EARN_ICONS[index]}
                  </span>
                  <h3 className="text-lg font-semibold text-rico-text">
                    {card.title}
                  </h3>
                  <p className="theme-copy flex-1 text-sm">{card.description}</p>
                  <a
                    href={earnLinks[index]}
                    target={earnLinks[index].startsWith('http') ? '_blank' : undefined}
                    rel={earnLinks[index].startsWith('http') ? 'noreferrer' : undefined}
                    className="theme-button-ghost self-start px-4 py-2 text-xs uppercase tracking-[0.16em]"
                  >
                    {card.cta}
                  </a>
                </motion.div>
              ))}
            </div>
          </section>

          <section className="theme-section mt-6 mb-10">
            <div className="theme-panel p-6 md:p-8">
              <p className="theme-kicker">{t('ecosystem.kicker')}</p>
              <h2 className="theme-section-title mt-2">{t('ecosystem.title')}</h2>
              <p className="theme-copy mt-3 text-sm md:text-base">
                {t('ecosystem.description')}
              </p>
              <hr className="theme-divider my-4" />
              <p className="text-xs text-rico-muted">{t('disclaimer')}</p>
            </div>
          </section>
        </div>
      </div>
    </>
  );
}
