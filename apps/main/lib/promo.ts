// The 2X $RICO flash promo. It runs until one fixed moment for everyone, so the countdown is real:
// set NEXT_PUBLIC_RICO_PROMO_ENDS_AT (ISO 8601, e.g. 2026-11-17T08:00:00Z) to the moment it closes.
// Once that time has passed the banner and pop-up disappear on their own.
const DEFAULT_ENDS_AT = "2026-11-17T08:00:00Z";

// The pool is measured from the farming vault's total RICO accrued, which only ever grows. This is that
// total (in RICO) at the moment the promo opens: the bar shows the accrual since then against poolRico.
// Set NEXT_PUBLIC_RICO_PROMO_START_ACCRUED to the vault's totalRicoAccrued() at launch.
const DEFAULT_START_ACCRUED = 291_270.1;

const parsedEnd = Date.parse(process.env.NEXT_PUBLIC_RICO_PROMO_ENDS_AT || DEFAULT_ENDS_AT);
const parsedStart = Number.parseFloat(process.env.NEXT_PUBLIC_RICO_PROMO_START_ACCRUED ?? "");

export const RICO_PROMO = {
  endsAt: Number.isFinite(parsedEnd) ? parsedEnd : Date.parse(DEFAULT_ENDS_AT),
  durationMs: 24 * 60 * 60 * 1000,
  poolRico: 50_000,
  startAccrued: Number.isFinite(parsedStart) ? parsedStart : DEFAULT_START_ACCRUED,
} as const;
