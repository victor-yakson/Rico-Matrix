import type { ReactNode } from 'react';

// Small stroke icon set for the token page.
const base = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.6,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
};
const make = (d: ReactNode) =>
  function Icon({ className = 'h-5 w-5' }: { className?: string }) {
    return (
      <svg {...base} className={className}>
        {d}
      </svg>
    );
  };

export const GasIcon = make(<><path d="M4 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16M3 21h12" /><path d="M7 8h4M14 9h2a2 2 0 0 1 2 2v5a1.5 1.5 0 0 0 3 0V8l-3-3" /></>);
export const FlameIcon = make(<path d="M12 3c1 3-2 4-2 7a3 3 0 0 0 6 0c0-1-.5-2-1-3 3 1.5 4 4.5 4 7a7 7 0 0 1-14 0c0-4 3-6 7-11Z" />);
export const LockIcon = make(<><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></>);
export const BotIcon = make(<><rect x="4" y="8" width="16" height="11" rx="3" /><path d="M12 4v4M9 13v1.5M15 13v1.5" /></>);
export const VoteIcon = make(<><path d="M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM3 20a6 6 0 0 1 12 0" /><path d="M16 5.5a3 3 0 0 1 0 5.5M18 14.5a6 6 0 0 1 3 5.5" /></>);
export const BookIcon = make(<><path d="M4 5.5c2-1 4.5-1 7 0v13c-2.5-1-5-1-7 0v-13Z" /><path d="M20 5.5c-2-1-4.5-1-7 0v13c2.5-1 5-1 7 0v-13Z" /></>);
export const CheckIcon = make(<path d="m5 12.5 4.5 4.5L19 7.5" />);
export const CopyIcon = make(<><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M5 15V6a2 2 0 0 1 2-2h8" /></>);
export const ArrowUpRightIcon = make(<path d="M7 17 17 7M8 7h9v9" />);
export const PlusIcon = make(<path d="M12 5v14M5 12h14" />);
export const SwapIcon = make(<path d="M7 4 3 8l4 4M3 8h14M17 12l4 4-4 4M21 16H7" />);
export const CoinsIcon = make(<><circle cx="9" cy="9" r="5.5" /><path d="M14.5 6.5a5.5 5.5 0 1 1-3 10" /></>);
export const TelegramIcon = ({ className = 'h-5 w-5' }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M21.9 4.3 18.7 19.4c-.2 1-.9 1.3-1.7.8l-4.7-3.5-2.3 2.2c-.3.3-.5.5-1 .5l.3-4.8 8.7-7.9c.4-.3-.1-.5-.6-.2L6.6 13.2l-4.6-1.4c-1-.3-1-1 .2-1.5L20.2 3.3c.9-.3 1.6.2 1.7 1Z" />
  </svg>
);
