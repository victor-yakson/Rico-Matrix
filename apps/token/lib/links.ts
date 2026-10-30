export const TELEGRAM_URL = 'https://t.me/rico_tokens';
export const WHITEPAPER_URL = '/RICO-Token-Whitepaper.pdf';

// The $RICO contract shown on this site. Deliberately not read from the shared
// @rico-matrix/contracts constant or an env var: the staking and migration apps
// still resolve their own token address from there.
export const RICO_TOKEN_ADDRESS = '0xCcA2feB0Daa949eA193B8d10aCD00440A43A68D7' as const;
export const BSCSCAN_URL = `https://bscscan.com/token/${RICO_TOKEN_ADDRESS}`;
export const MAIN_APP_URL =
  process.env.NEXT_PUBLIC_MAIN_APP_URL || 'https://matrix.ricomatrix.com';
