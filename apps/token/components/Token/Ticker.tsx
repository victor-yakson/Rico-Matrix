'use client';

import { useTranslations } from 'next-intl';

// Endless strip of the token's headline facts.
export function Ticker() {
  const t = useTranslations('TokenPage.hero');
  const items = t.raw('ticker') as string[];
  const loop = [...items, ...items];

  return (
    <div
      aria-hidden="true"
      className="relative -mx-4 overflow-hidden border-y border-white/[0.07] bg-white/[0.02] py-3.5 sm:-mx-6 lg:-mx-8"
      style={{ WebkitMaskImage: 'linear-gradient(90deg, transparent, #000 12%, #000 88%, transparent)', maskImage: 'linear-gradient(90deg, transparent, #000 12%, #000 88%, transparent)' }}
    >
      <div className="tk-marquee">
        {loop.map((item, i) => (
          <span key={`${item}-${i}`} className="tk-mono flex items-center gap-6 pr-6 text-xs uppercase tracking-[0.2em] text-slate-400">
            {item}
            <span className="h-1 w-1 rounded-full bg-[var(--tk-gold)]/70" />
          </span>
        ))}
      </div>
    </div>
  );
}
