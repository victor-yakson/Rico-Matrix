'use client';

import Image from 'next/image';
import { useTranslations } from 'next-intl';
import { BSCSCAN_URL, TELEGRAM_URL, WHITEPAPER_URL } from '@/lib/links';

export function Footer() {
  const t = useTranslations('TokenPage');

  return (
    <footer className="border-t border-white/[0.08] pb-28 pt-12 lg:pb-12">
      <div className="flex flex-col gap-10 md:flex-row md:justify-between">
        <div className="max-w-sm">
          <div className="flex items-center gap-3">
            <Image src="/rico-token.png" alt="" width={36} height={36} className="h-9 w-9" />
            <span className="tk-display text-lg font-semibold text-white">RICO Token</span>
          </div>
          <p className="mt-3 text-sm text-slate-400">{t('footer.tagline')}</p>
          <p className="tk-mono mt-3 text-xs text-slate-600">ricotoken.org</p>
        </div>
        <div>
          <p className="tk-mono text-[0.64rem] uppercase tracking-[0.18em] text-slate-500">{t('footer.links')}</p>
          <ul className="mt-3 space-y-2 text-sm">
            <li><a className="text-slate-300 transition hover:text-[var(--tk-gold)]" href={WHITEPAPER_URL} target="_blank" rel="noreferrer">{t('hero.whitepaper')}</a></li>
            <li><a className="text-slate-300 transition hover:text-[var(--tk-gold)]" href={TELEGRAM_URL} target="_blank" rel="noreferrer">Telegram</a></li>
            <li><a className="text-slate-300 transition hover:text-[var(--tk-gold)]" href={BSCSCAN_URL} target="_blank" rel="noreferrer">BscScan</a></li>
          </ul>
        </div>
      </div>
      <p className="mt-10 max-w-3xl text-xs leading-relaxed text-slate-600">{t('disclaimer')}</p>
      <p className="tk-mono mt-4 text-[0.68rem] text-slate-700">© {new Date().getFullYear()} RICO Token. {t('footer.rights')}</p>
    </footer>
  );
}
