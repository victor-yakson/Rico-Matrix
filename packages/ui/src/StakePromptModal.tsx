"use client";

import { AnimatePresence, motion } from "framer-motion";
import Link from "next/link";

export interface StakePromptModalProps {
  open: boolean;
  /** Close without acting. */
  onClose: () => void;
  /** Where "Stake it" goes — the staking app. */
  ctaHref: string;
  /**
   * True when the CTA leaves this app (the main app pointing at the staking
   * app), which needs a plain anchor rather than a client-side route push.
   */
  ctaExternal?: boolean;
  /** Formatted amount just claimed, e.g. "12,400.00". */
  claimed: string;
  /** Best APY on offer, as a whole percent — 150 for the 5-year plan. */
  topApyPercent?: number;
}

/**
 * Shown right after a successful $RICO claim, offering to put the claimed
 * tokens to work. Deliberately dismissible and never auto-navigating: the user
 * has just received tokens and the claim already succeeded, so this is an
 * offer, not a step they have to clear.
 */
export const StakePromptModal = ({
  open,
  onClose,
  ctaHref,
  ctaExternal = false,
  claimed,
  topApyPercent = 150,
}: StakePromptModalProps) => {
  const cta =
    "flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-yellow-300 via-amber-400 to-yellow-500 px-6 py-3 text-base font-bold text-black shadow-[0_0_22px_rgba(245,158,11,0.45)] transition hover:brightness-110 active:scale-[0.98]";

  const plans = [
    { term: "1 year", apy: 25 },
    { term: "3 years", apy: 85 },
    { term: "5 years", apy: topApyPercent },
  ];

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[85] flex items-center justify-center px-4 py-8"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="stake-prompt-title"
        >
          <motion.div
            className="absolute inset-0 bg-black/75 backdrop-blur-sm"
            onClick={onClose}
            aria-hidden="true"
          />

          <motion.div
            className="relative w-full max-w-md rounded-3xl border border-emerald-400/30 bg-gradient-to-br from-slate-950 via-black to-slate-900 p-7 text-center shadow-[0_40px_120px_rgba(0,0,0,0.85)] md:p-9"
            initial={{ scale: 0.85, opacity: 0, y: 20 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.9, opacity: 0, y: 10 }}
            transition={{ type: "spring", stiffness: 260, damping: 20 }}
          >
            <button
              onClick={onClose}
              aria-label="Close"
              className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-full border border-slate-700 text-slate-400 transition hover:border-yellow-400 hover:text-yellow-300"
            >
              ✕
            </button>

            <motion.div
              className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-400 via-teal-400 to-emerald-500 text-3xl text-black shadow-[0_0_40px_rgba(16,185,129,0.45)]"
              initial={{ scale: 0, rotate: -20 }}
              animate={{ scale: 1, rotate: 0 }}
              transition={{ type: "spring", stiffness: 220, damping: 14, delay: 0.12 }}
            >
              ✓
            </motion.div>

            <p className="mb-2 text-xs font-semibold uppercase tracking-[0.3em] text-emerald-300/80">
              Claimed
            </p>
            <h2 id="stake-prompt-title" className="mb-3 text-2xl font-bold text-slate-50 md:text-3xl">
              {claimed} $RICO is yours
            </h2>
            <p className="mb-5 text-sm text-slate-300">
              It is in your wallet now. Stake it and it earns a fixed APY for the term you pick, with rewards
              claimable every 30 days.
            </p>

            <div className="mb-5 space-y-2 rounded-2xl border border-white/8 bg-white/[0.03] p-4 text-left">
              {plans.map((p) => (
                <div key={p.term} className="flex items-center justify-between gap-3 text-sm">
                  <span className="text-slate-400">{p.term}</span>
                  <span className="font-semibold tabular-nums text-emerald-300">{p.apy}% APY</span>
                </div>
              ))}
            </div>

            <p className="mb-5 text-xs leading-relaxed text-slate-500">
              Staking locks your $RICO until the term ends — there is no early exit. Rewards are paid from the
              staking reward pool.
            </p>

            <div className="flex flex-col gap-3">
              {ctaExternal ? (
                <a href={ctaHref} className={cta}>
                  Stake it →
                </a>
              ) : (
                <Link href={ctaHref} className={cta} onClick={onClose}>
                  Stake it →
                </Link>
              )}
              <button
                onClick={onClose}
                className="text-sm font-medium text-slate-400 transition hover:text-slate-200"
              >
                Keep it in my wallet
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
