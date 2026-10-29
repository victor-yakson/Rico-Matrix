'use client';

import Image from 'next/image';
import { motion, useReducedMotion } from 'framer-motion';
import { useTranslations } from 'next-intl';
import { BSCSCAN_URL, TELEGRAM_URL, WHITEPAPER_URL } from '@/lib/links';

type Stat = { value: string; label: string };

export function Hero() {
  const t = useTranslations('TokenPage.hero');
  const reduce = useReducedMotion();
  const stats = t.raw('stats') as Stat[];

  return (
    <motion.section
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45 }}
      className="theme-panel relative overflow-hidden p-6 md:p-10 lg:p-12"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-24 -top-24 h-[28rem] w-[28rem] rounded-full bg-[radial-gradient(circle,rgba(241,210,133,0.18),rgba(21,128,61,0.08)_45%,transparent_70%)]"
      />
      <div className="relative grid items-center gap-10 lg:grid-cols-[1.15fr_0.85fr]">
        <div>
          <p className="theme-kicker">{t('kicker')}</p>
          <h1 className="theme-title theme-title-accent mt-3 md:text-5xl">
            {t('title')}
          </h1>
          <p className="theme-copy mt-4 max-w-2xl text-sm md:text-base">
            {t('description')}
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <a
              href={TELEGRAM_URL}
              target="_blank"
              rel="noreferrer"
              className="theme-button-primary px-5 py-3 text-xs uppercase tracking-[0.18em]"
            >
              {t('telegram')}
            </a>
            <a
              href={WHITEPAPER_URL}
              target="_blank"
              rel="noreferrer"
              className="theme-button-secondary px-5 py-3 text-xs uppercase tracking-[0.18em]"
            >
              {t('whitepaper')}
            </a>
            <a
              href={BSCSCAN_URL}
              target="_blank"
              rel="noreferrer"
              className="theme-button-ghost px-5 py-3 text-xs uppercase tracking-[0.18em]"
            >
              {t('viewContract')}
            </a>
          </div>
        </div>

        <div className="relative mx-auto w-full max-w-[22rem]">
          <motion.div
            animate={reduce ? undefined : { y: [0, -10, 0] }}
            transition={{ duration: 6, repeat: Infinity, ease: 'easeInOut' }}
          >
            <Image
              src="/rico-token.png"
              alt="$RICO token"
              width={512}
              height={512}
              priority
              className="h-auto w-full drop-shadow-[0_24px_60px_rgba(241,210,133,0.28)]"
            />
          </motion.div>
        </div>
      </div>

      <dl className="relative mt-10 grid grid-cols-2 gap-3 md:grid-cols-4">
        {stats.map((stat) => (
          <div key={stat.label} className="theme-stat-panel p-4">
            <dd className="text-2xl font-semibold text-rico-gold md:text-3xl">
              {stat.value}
            </dd>
            <dt className="mt-1 text-xs uppercase tracking-[0.14em] text-rico-muted">
              {stat.label}
            </dt>
          </div>
        ))}
      </dl>
    </motion.section>
  );
}
