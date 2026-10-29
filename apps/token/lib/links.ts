import { RICO_TOKEN_V2_ADDRESS } from '@rico-matrix/contracts';

export const TELEGRAM_URL = 'https://t.me/rico_tokens';
export const WHITEPAPER_URL = '/RICO-Token-Whitepaper.pdf';
export const BSCSCAN_URL = `https://bscscan.com/token/${RICO_TOKEN_V2_ADDRESS}`;
export const MAIN_APP_URL =
  process.env.NEXT_PUBLIC_MAIN_APP_URL || 'https://matrix.ricomatrix.com';
