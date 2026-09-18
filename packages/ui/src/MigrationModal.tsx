"use client";

import { type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import Link from "next/link";

export type MigrationModalUrgency = "normal" | "urgent" | "final";

export interface MigrationModalProps {
  open: boolean;
  /** Close without recording — the notice may reappear next visit. */
  onClose: () => void;
  /** Close and suppress this urgency tier for this wallet. */
  onDismiss: () => void;
  /** Where "Migrate now" goes. */
  ctaHref: string;
  /**
   * True when the CTA leaves this app (the main app pointing at the staking
   * app), which needs a plain anchor rather than a client-side route push.
   */
  ctaExternal?: boolean;
  /** Formatted legacy balance, omitted when the wallet holds none. */
  legacyBalance?: string;
  /** Formatted legacy stake, omitted when there is none to move. */
  legacyStake?: string;
  /** "24d 3h" */
  countdown: string;
  urgency?: MigrationModalUrgency;
}

const TONE: Record<
  MigrationModalUrgency,
  { kicker: string; title: string; ring: string; chip: string; lead: ReactNode }
> = {
  normal: {
    kicker: "Token Migration",
    title: "$RICO is moving to a new contract",
    ring: "border-yellow-500/30",
    chip: "border-yellow-500/30 bg-yellow-500/10 text-yellow-200",
    lead: (
      <>
        Swap your $RICO one for one into the new token. Your staked positions
        carry across with their{" "}
        <span className="font-semibold text-amber-200">
          original start dates and rates
        </span>
        .
      </>
    ),
  },
  urgent: {
    kicker: "Migration closing soon",
    title: "Only a few days left to migrate",
    ring: "border-amber-400/45",
    chip: "border-amber-400/40 bg-amber-400/10 text-amber-200",
    lead: (
      <>
        The migration window is closing. After it does,{" "}
        <span className="font-semibold text-amber-200">
          legacy $RICO can no longer be swapped
        </span>
        .
      </>
    ),
  },
  final: {
    kicker: "Final notice",
    title: "Migration closes within 48 hours",
    ring: "border-rose-500/50",
    chip: "border-rose-500/40 bg-rose-500/10 text-rose-200",
    lead: (
      <>
        This is your last chance to move your $RICO. Once the window closes the
        swap is{" "}
        <span className="font-semibold text-rose-200">permanently unavailable</span>
        .
      </>
    ),
  },
};

/**
 * The cross-app migration notice.
 *
 * Purely presentational so it can live in the shared UI package: each app
 * feeds it from `useMigrationPrompt` and supplies its own CTA target — an
 * in-app route for staking, a cross-app link for main.
 */
export const MigrationModal = ({
  open,
  onClose,
  onDismiss,
  ctaHref,
  ctaExternal = false,
  legacyBalance,
  legacyStake,
  countdown,
  urgency = "normal",
}: MigrationModalProps) => {
  const tone = TONE[urgency];

  const ctaClass =
    "flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-yellow-300 via-amber-400 to-yellow-500 px-6 py-3 text-base font-bold text-black shadow-[0_0_22px_rgba(245,158,11,0.45)] transition hover:brightness-110 active:scale-[0.98]";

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
          aria-labelledby="migration-modal-title"
        >
          <motion.div
            className="absolute inset-0 bg-black/75 backdrop-blur-sm"
            onClick={onClose}
            aria-hidden="true"
          />

          <motion.div
            className={`relative w-full max-w-md rounded-3xl border ${tone.ring} bg-gradient-to-br from-slate-950 via-black to-slate-900 p-7 text-center shadow-[0_40px_120px_rgba(0,0,0,0.85)] md:p-9`}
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
              className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-yellow-400 via-amber-400 to-orange-500 text-3xl text-black shadow-[0_0_40px_rgba(245,158,11,0.5)]"
              initial={{ scale: 0, rotate: -20 }}
              animate={{ scale: 1, rotate: 0 }}
              transition={{ type: "spring", stiffness: 220, damping: 14, delay: 0.12 }}
            >
              ⇄
            </motion.div>

            <p className="mb-2 text-xs font-semibold uppercase tracking-[0.3em] text-yellow-300/80">
              {tone.kicker}
            </p>
            <h2
              id="migration-modal-title"
              className="mb-3 text-2xl font-bold text-slate-50 md:text-3xl"
            >
              {tone.title}
            </h2>
            <p className="mb-5 text-sm text-slate-300">{tone.lead}</p>

            {/* What this specific wallet has to move. Omitted entirely when
                there is nothing on that side, so the list never shows a
                meaningless zero. */}
            {(legacyBalance || legacyStake) && (
              <div className="mb-5 space-y-2 rounded-2xl border border-white/8 bg-white/[0.03] p-4 text-left">
                {legacyBalance && (
                  <div className="flex items-center justify-between gap-3 text-sm">
                    <span className="text-slate-400">Legacy $RICO to swap</span>
                    <span className="font-semibold tabular-nums text-slate-100">
                      {legacyBalance}
                    </span>
                  </div>
                )}
                {legacyStake && (
                  <div className="flex items-center justify-between gap-3 text-sm">
                    <span className="text-slate-400">Staked on old contract</span>
                    <span className="font-semibold tabular-nums text-slate-100">
                      {legacyStake}
                    </span>
                  </div>
                )}
              </div>
            )}

            <div
              className={`mb-6 inline-flex items-center gap-2 rounded-full border px-4 py-1.5 text-xs font-medium ${tone.chip}`}
            >
              <span className="h-1.5 w-1.5 rounded-full bg-current" />
              {countdown} left to migrate
            </div>

            <div className="flex flex-col gap-3">
              {ctaExternal ? (
                <a href={ctaHref} onClick={onDismiss} className={ctaClass}>
                  Migrate now →
                </a>
              ) : (
                <Link href={ctaHref} onClick={onDismiss} className={ctaClass}>
                  Migrate now →
                </Link>
              )}
              <button
                onClick={onDismiss}
                className="rounded-xl border border-slate-700 px-6 py-2.5 text-sm font-medium text-slate-400 transition hover:border-slate-500 hover:text-slate-200"
              >
                Remind me later
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
