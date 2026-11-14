// The 2X $RICO flash promo. It runs until one fixed moment for everyone, so the countdown is real:
// set NEXT_PUBLIC_RICO_PROMO_ENDS_AT (ISO 8601, e.g. 2026-11-15T08:00:00Z) to the moment it closes.
// Once that time has passed the banner and pop-up disappear on their own.
const DEFAULT_ENDS_AT = "2026-11-15T08:00:00Z";

const parsed = Date.parse(process.env.NEXT_PUBLIC_RICO_PROMO_ENDS_AT || DEFAULT_ENDS_AT);

export const RICO_PROMO = {
  endsAt: Number.isFinite(parsed) ? parsed : Date.parse(DEFAULT_ENDS_AT),
  durationMs: 24 * 60 * 60 * 1000,
  poolRico: 50_000,
} as const;
