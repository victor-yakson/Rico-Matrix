'use client';

import { motion, useReducedMotion } from 'framer-motion';
import { useTranslations } from 'next-intl';
import { Reveal, SectionHeading } from './Section';

type Row = { label: string; percent: number; amount: string };
type Metric = { label: string; value: string };

export function Tokenomics() {
  const t = useTranslations('TokenPage.tokenomics');
  const reduce = useReducedMotion();
  const rows = t.raw('rows') as Row[];
  const launch = t.raw('launch') as Metric[];
  const max = Math.max(...rows.map((r) => r.percent));

  return (
    <section id="tokenomics" className="theme-section mt-14 scroll-mt-24">
      <SectionHeading
        kicker={t('kicker')}
        title={t('title')}
        description={t('description')}
      />

      <div className="theme-panel p-6 md:p-8">
        <ul className="space-y-5">
          {rows.map((row, index) => (
            <li key={row.label}>
              <div className="flex items-baseline justify-between gap-4 text-sm">
                <span className="text-rico-text">{row.label}</span>
                <span className="shrink-0 font-semibold text-rico-gold">
                  {row.percent}% <span className="text-rico-muted">({row.amount})</span>
                </span>
              </div>
              <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-white/6">
                <motion.div
                  className="h-full rounded-full bg-[linear-gradient(90deg,#15803d,#f1d285)]"
                  initial={reduce ? false : { width: 0 }}
                  whileInView={{ width: `${(row.percent / max) * 100}%` }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.8, delay: index * 0.07, ease: 'easeOut' }}
                  style={reduce ? { width: `${(row.percent / max) * 100}%` } : undefined}
                />
              </div>
            </li>
          ))}
        </ul>
      </div>

      <h3 className="mt-10 mb-4 text-lg font-semibold text-rico-text">
        {t('launchTitle')}
      </h3>
      <Reveal>
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {launch.map((metric) => (
            <div key={metric.label} className="theme-stat-panel p-4">
              <p className="text-xs uppercase tracking-[0.14em] text-rico-muted">
                {metric.label}
              </p>
              <p className="mt-2 text-lg font-semibold text-rico-gold sm:text-xl">
                {metric.value}
              </p>
            </div>
          ))}
        </div>
      </Reveal>
    </section>
  );
}
