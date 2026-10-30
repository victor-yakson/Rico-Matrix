'use client';

import { useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { useTranslations } from 'next-intl';
import { Reveal, SectionHeading, SpotCard } from './Section';

type Row = { label: string; percent: number; amount: string };
type Metric = { label: string; value: string };

const COLORS = ['#f1d285', '#d6a13c', '#34d399', '#10b981', '#2dd4bf', '#a3e635', '#fde68a'];
const R = 78;
const C = 2 * Math.PI * R;

export function Tokenomics() {
  const t = useTranslations('TokenPage.tokenomics');
  const reduce = useReducedMotion();
  const rows = t.raw('rows') as Row[];
  const launch = t.raw('launch') as Metric[];
  const [active, setActive] = useState<number | null>(null);

  const assigned = rows.reduce((sum, r) => sum + r.percent, 0);
  const remainder = Math.max(0, 100 - assigned);
  const arcs = rows.map((row, i) => ({
    len: (row.percent / 100) * C,
    offset: (rows.slice(0, i).reduce((sum, r) => sum + r.percent, 0) / 100) * C,
    color: COLORS[i % COLORS.length],
  }));
  const assignedLen = (assigned / 100) * C;
  const focus = active !== null ? rows[active] : null;

  return (
    <section id="tokenomics" className="scroll-mt-24 py-16 md:py-24">
      <SectionHeading kicker={t('kicker')} title={t('title')} description={t('description')} />

      <Reveal>
        <SpotCard className="p-5 md:p-8">
          <div className="grid items-center gap-8 md:grid-cols-[minmax(0,320px)_1fr] md:gap-12">
            <div className="relative mx-auto aspect-square w-full max-w-[20rem]">
              <svg viewBox="0 0 200 200" className="h-full w-full -rotate-90" role="img" aria-label={t('title')}>
                <circle cx="100" cy="100" r={R} fill="none" stroke="rgba(255,255,255,0.05)" strokeWidth="22" />
                {remainder > 0 && (
                  <circle
                    cx="100"
                    cy="100"
                    r={R}
                    fill="none"
                    stroke="rgba(255,255,255,0.12)"
                    strokeWidth="22"
                    strokeDasharray={`${(remainder / 100) * C - 2} ${C}`}
                    strokeDashoffset={-assignedLen}
                  />
                )}
                {arcs.map((arc, i) => (
                  <motion.circle
                    key={rows[i].label}
                    cx="100"
                    cy="100"
                    r={R}
                    fill="none"
                    stroke={arc.color}
                    strokeWidth={active === i ? 26 : 22}
                    strokeDashoffset={-arc.offset}
                    initial={reduce ? false : { strokeDasharray: `0 ${C}` }}
                    whileInView={{ strokeDasharray: `${Math.max(arc.len - 2, 0)} ${C}` }}
                    viewport={{ once: true }}
                    transition={{ duration: 0.9, delay: i * 0.08, ease: 'easeOut' }}
                    style={{ opacity: active === null || active === i ? 1 : 0.28, transition: 'opacity .2s, stroke-width .2s', cursor: 'pointer' }}
                    onMouseEnter={() => setActive(i)}
                    onMouseLeave={() => setActive(null)}
                  />
                ))}
              </svg>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                {focus ? (
                  <>
                    <span className="tk-display text-4xl font-semibold text-white">{focus.percent}%</span>
                    <span className="tk-mono mt-1 max-w-[9rem] text-[0.6rem] uppercase leading-tight tracking-[0.12em] text-slate-400">{focus.label}</span>
                  </>
                ) : (
                  <>
                    <span className="tk-display text-4xl font-semibold text-white">100M</span>
                    <span className="tk-mono mt-1 text-[0.62rem] uppercase tracking-[0.18em] text-slate-500">{t('center')}</span>
                  </>
                )}
              </div>
            </div>

            <ul className="space-y-1">
              {rows.map((row, i) => (
                <li key={row.label}>
                  <button
                    type="button"
                    onMouseEnter={() => setActive(i)}
                    onMouseLeave={() => setActive(null)}
                    onFocus={() => setActive(i)}
                    onBlur={() => setActive(null)}
                    className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left transition ${active === i ? 'bg-white/[0.06]' : 'hover:bg-white/[0.03]'}`}
                  >
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: COLORS[i % COLORS.length] }} />
                    <span className="min-w-0 flex-1 text-sm text-slate-200">{row.label}</span>
                    <span className="tk-mono shrink-0 text-xs text-slate-400">{row.amount}</span>
                    <span className="tk-display w-12 shrink-0 text-right text-base font-semibold text-white">{row.percent}%</span>
                  </button>
                </li>
              ))}
              {remainder > 0 && (
                <li className="flex items-center gap-3 px-3 py-2.5 opacity-60">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full border border-white/40" />
                  <span className="min-w-0 flex-1 text-sm text-slate-300">{t('unassigned')}</span>
                  <span className="tk-mono shrink-0 text-xs text-slate-400">{remainder}M</span>
                  <span className="tk-display w-12 shrink-0 text-right text-base font-semibold text-white">{remainder}%</span>
                </li>
              )}
            </ul>
          </div>
        </SpotCard>
      </Reveal>

      <h3 className="tk-display mb-4 mt-12 text-xl font-semibold text-white">{t('launchTitle')}</h3>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 md:gap-4">
        {launch.map((metric, i) => (
          <Reveal key={metric.label} delay={i * 0.05}>
            <SpotCard className="h-full p-5">
              <p className="tk-mono text-[0.64rem] uppercase tracking-[0.16em] text-slate-500">{metric.label}</p>
              <p className="tk-display mt-2 text-xl font-semibold text-[var(--tk-gold)] sm:text-2xl">{metric.value}</p>
            </SpotCard>
          </Reveal>
        ))}
      </div>
    </section>
  );
}
