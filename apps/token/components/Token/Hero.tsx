'use client';

import Image from 'next/image';
import { useState } from 'react';
import { motion, useMotionValue, useReducedMotion, useSpring, useTransform } from 'framer-motion';
import { useTranslations } from 'next-intl';
import { BSCSCAN_URL, RICO_TOKEN_ADDRESS, TELEGRAM_URL, WHITEPAPER_URL } from '@/lib/links';
import { CountUp } from './Section';
import { ArrowUpRightIcon, CheckIcon, CopyIcon, TelegramIcon } from './icons';

type Stat = { value: string; label: string };

const shortAddr = (a: string) => `${a.slice(0, 8)}…${a.slice(-6)}`;

// "100M" -> count up to 100 with suffix "M"; non-numeric values stay static.
function StatValue({ value }: { value: string }) {
  const m = /^(\d+)(.*)$/.exec(value);
  if (!m) return <>{value}</>;
  return <CountUp to={Number(m[1])} suffix={m[2]} />;
}

function Coin() {
  const reduce = useReducedMotion();
  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const rotateY = useSpring(useTransform(mx, [-0.5, 0.5], [-16, 16]), { stiffness: 110, damping: 14 });
  const rotateX = useSpring(useTransform(my, [-0.5, 0.5], [12, -12]), { stiffness: 110, damping: 14 });

  return (
    <div
      className="relative mx-auto aspect-square w-full max-w-[17rem] sm:max-w-[26rem]"
      onPointerMove={(e) => {
        if (reduce) return;
        const r = e.currentTarget.getBoundingClientRect();
        mx.set((e.clientX - r.left) / r.width - 0.5);
        my.set((e.clientY - r.top) / r.height - 0.5);
      }}
      onPointerLeave={() => {
        mx.set(0);
        my.set(0);
      }}
    >
      {/* glow */}
      <div aria-hidden="true" className="absolute inset-[6%] rounded-full bg-[radial-gradient(circle,rgba(241,210,133,0.35),rgba(16,185,129,0.18)_50%,transparent_72%)] blur-2xl" />

      {/* rotating text ring */}
      <svg viewBox="0 0 400 400" aria-hidden="true" className="tk-spin absolute inset-0 h-full w-full">
        <defs>
          <path id="tk-ring" d="M200,200 m-186,0 a186,186 0 1,1 372,0 a186,186 0 1,1 -372,0" />
        </defs>
        <text className="tk-mono" fill="rgba(241,210,133,0.55)" fontSize="13" letterSpacing="7.2">
          <textPath href="#tk-ring">
            $RICO • AUTOMATED TRADING • BNB SMART CHAIN • DEFLATIONARY • HARD CAPPED •
          </textPath>
        </text>
      </svg>
      <div aria-hidden="true" className="absolute inset-[7%] rounded-full border border-white/[0.06]" />

      <motion.div style={reduce ? undefined : { rotateX, rotateY, transformPerspective: 900 }} className="absolute inset-[13%]">
        <div className="tk-float h-full w-full">
          <Image
            src="/rico-token.png"
            alt="$RICO token"
            width={512}
            height={512}
            priority
            className="h-full w-full drop-shadow-[0_30px_60px_rgba(0,0,0,0.65)]"
          />
        </div>
      </motion.div>
    </div>
  );
}

export function Hero() {
  const t = useTranslations('TokenPage');
  const [copied, setCopied] = useState(false);
  const stats = t.raw('hero.stats') as Stat[];

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(RICO_TOKEN_ADDRESS);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Address stays visible and selectable.
    }
  };

  return (
    <section className="relative pt-6 pb-16 md:pt-14 md:pb-24">
      <div className="grid items-center gap-10 lg:grid-cols-[1.1fr_0.9fr] lg:gap-6">
        <div>
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
            className="tk-chip"
          >
            <span className="tk-live-dot" />
            {t('hero.live')}
          </motion.div>

          <motion.h1
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.65, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
            className="tk-display mt-6 text-[2.6rem] font-semibold leading-[0.98] text-white sm:text-6xl lg:text-[4.4rem]"
          >
            {t('hero.titleLead')}
            <br />
            <span className="tk-grad">{t('hero.titleAccent')}</span>
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.2 }}
            className="mt-6 max-w-xl text-base leading-relaxed text-slate-400 md:text-lg"
          >
            {t('hero.description')}
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.3 }}
            className="mt-8 grid gap-3 sm:flex sm:flex-wrap"
          >
            <a href={TELEGRAM_URL} target="_blank" rel="noreferrer" className="tk-btn tk-btn-primary">
              <TelegramIcon className="h-4 w-4" />
              {t('hero.telegram')}
            </a>
            <a href={WHITEPAPER_URL} target="_blank" rel="noreferrer" className="tk-btn tk-btn-ghost">
              {t('hero.whitepaper')}
              <ArrowUpRightIcon className="h-4 w-4" />
            </a>
          </motion.div>

          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.6, delay: 0.45 }}
            className="mt-6 flex flex-wrap items-center gap-2"
          >
            <button
              type="button"
              onClick={copy}
              title={RICO_TOKEN_ADDRESS}
              className="tk-chip transition hover:border-[rgba(241,210,133,0.5)]"
            >
              <span className="text-slate-500">CA</span>
              <span className="text-slate-100">{shortAddr(RICO_TOKEN_ADDRESS)}</span>
              {copied ? <CheckIcon className="h-3.5 w-3.5 text-[var(--tk-em)]" /> : <CopyIcon className="h-3.5 w-3.5 text-slate-400" />}
              <span className="sr-only">{copied ? t('contract.copied') : t('contract.copy')}</span>
            </button>
            <a href={BSCSCAN_URL} target="_blank" rel="noreferrer" className="tk-chip transition hover:border-[rgba(241,210,133,0.5)]">
              {t('hero.viewContract')}
              <ArrowUpRightIcon className="h-3.5 w-3.5 text-slate-400" />
            </a>
          </motion.div>
        </div>

        <motion.div
          initial={{ opacity: 0, scale: 0.92 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.9, delay: 0.15, ease: [0.22, 1, 0.36, 1] }}
          className="relative"
        >
          <Coin />
        </motion.div>
      </div>

      <dl className="mt-10 grid grid-cols-2 gap-2.5 md:mt-14 md:grid-cols-4 md:gap-4">
        {stats.map((stat) => (
          <div key={stat.label} className="tk-card p-5 md:p-6">
            <dd className="tk-display text-3xl font-semibold text-white md:text-4xl">
              <StatValue value={stat.value} />
            </dd>
            <dt className="tk-mono mt-2 text-[0.68rem] uppercase tracking-[0.16em] text-slate-500">{stat.label}</dt>
          </div>
        ))}
      </dl>
    </section>
  );
}
