'use client';

import { motion, useReducedMotion } from 'framer-motion';
import { useTranslations } from 'next-intl';
import { TELEGRAM_URL } from '@/lib/links';
import { Reveal, SoonBadge, SpotCard } from './Section';
import { LockIcon, TelegramIcon } from './icons';

type Stream = { name: string; subtitle: string; points: string[] };
type Vault = { name: string; term: string; multiplier: string; shares: string };

const MULTIPLIERS = [1, 2.25, 4];

export function StakingSoon() {
  const t = useTranslations('TokenPage.staking');
  const reduce = useReducedMotion();
  const streams = t.raw('streams') as Stream[];
  const vaults = t.raw('vaults') as Vault[];

  return (
    <section id="staking" className="scroll-mt-24 py-16 md:py-24">
      <Reveal>
        <div className="relative overflow-hidden rounded-3xl border border-[rgba(241,210,133,0.2)] bg-[#07100c] p-6 md:p-12">
          <div aria-hidden="true" className="absolute -left-24 -top-24 h-96 w-96 rounded-full bg-emerald-500/20 blur-[100px]" />
          <div aria-hidden="true" className="absolute -bottom-32 right-0 h-96 w-96 rounded-full bg-[var(--tk-gold)]/15 blur-[110px]" />

          <div className="relative grid gap-10 lg:grid-cols-[1fr_1fr] lg:items-center lg:gap-14">
            <div>
              <div className="flex flex-wrap items-center gap-3">
                <p className="tk-kicker">{t('kicker')}</p>
                <SoonBadge>{t('badge')}</SoonBadge>
              </div>
              <h2 className="tk-display mt-5 text-4xl font-semibold leading-[1.02] text-white md:text-5xl">{t('title')}</h2>
              <p className="mt-4 max-w-lg text-base leading-relaxed text-slate-400">{t('description')}</p>

              <p className="tk-mono mt-6 rounded-xl border border-white/10 bg-black/30 px-4 py-3 text-[0.78rem] leading-relaxed text-[var(--tk-gold)]">
                {t('formula')}
              </p>

              <div className="mt-7 flex flex-wrap gap-3">
                <button type="button" disabled aria-disabled="true" className="tk-btn tk-btn-primary">
                  <LockIcon className="h-4 w-4" />
                  {t('disabled')}
                </button>
                <a href={TELEGRAM_URL} target="_blank" rel="noreferrer" className="tk-btn tk-btn-ghost">
                  <TelegramIcon className="h-4 w-4" />
                  {t('notify')}
                </a>
              </div>
            </div>

            {/* Vault multipliers, drawn as rising locked towers */}
            <div>
              <div className="flex h-64 items-end gap-3 sm:gap-4">
                {vaults.map((vault, i) => (
                  <div key={vault.name} className="flex h-full flex-1 flex-col justify-end">
                    <motion.div
                      initial={reduce ? false : { height: 0 }}
                      whileInView={{ height: `${(MULTIPLIERS[i] / 4) * 78 + 14}%` }}
                      viewport={{ once: true }}
                      transition={{ duration: 0.9, delay: 0.15 + i * 0.15, ease: [0.22, 1, 0.36, 1] }}
                      className="relative flex flex-col items-center justify-between overflow-hidden rounded-t-xl border border-b-0 border-[rgba(241,210,133,0.3)] bg-gradient-to-b from-[rgba(241,210,133,0.22)] to-[rgba(241,210,133,0.03)] p-3"
                    >
                      <span className="tk-display text-2xl font-semibold text-white sm:text-3xl">{vault.multiplier}</span>
                      <LockIcon className="h-5 w-5 text-[var(--tk-gold)]/80" />
                    </motion.div>
                  </div>
                ))}
              </div>
              <div className="flex gap-3 border-t border-white/15 pt-3 sm:gap-4">
                {vaults.map((vault) => (
                  <div key={vault.name} className="flex-1 text-center">
                    <p className="tk-mono text-[0.62rem] uppercase tracking-[0.14em] text-[var(--tk-gold)]">{vault.name}</p>
                    <p className="mt-1 text-xs text-slate-400">{vault.term}</p>
                  </div>
                ))}
              </div>
              <p className="mt-5 text-xs leading-relaxed text-slate-500">{t('vaultsText')} {t('logic')}</p>
            </div>
          </div>

          <div className="relative mt-10 grid gap-3 md:grid-cols-2 md:gap-4">
            {streams.map((stream) => (
              <SpotCard key={stream.name} className="p-5">
                <div className="flex items-center justify-between">
                  <p className="tk-display text-lg font-semibold text-white">{stream.name}</p>
                  <span className="tk-mono text-[0.6rem] uppercase tracking-[0.14em] text-slate-500">{stream.subtitle}</span>
                </div>
                <ul className="mt-4 space-y-2 text-sm text-slate-400">
                  {stream.points.map((point) => (
                    <li key={point} className="flex gap-3">
                      <span aria-hidden="true" className="mt-2 h-1 w-1 shrink-0 rounded-full bg-[var(--tk-em)]" />
                      {point}
                    </li>
                  ))}
                </ul>
              </SpotCard>
            ))}
          </div>
        </div>
      </Reveal>
    </section>
  );
}
