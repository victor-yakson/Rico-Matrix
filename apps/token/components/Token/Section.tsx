'use client';

import type { ReactNode } from 'react';
import { motion, useReducedMotion } from 'framer-motion';

// Fades content up as it scrolls into view; collapses to a static wrapper
// for visitors who ask for reduced motion.
export function Reveal({
  children,
  delay = 0,
  className,
}: {
  children: ReactNode;
  delay?: number;
  className?: string;
}) {
  const reduce = useReducedMotion();
  if (reduce) return <div className={className}>{children}</div>;
  return (
    <motion.div
      initial={{ opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-60px' }}
      transition={{ duration: 0.45, delay, ease: 'easeOut' }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function SectionHeading({
  kicker,
  title,
  description,
  align = 'left',
}: {
  kicker: string;
  title: string;
  description?: string;
  align?: 'left' | 'center';
}) {
  return (
    <div className={`mb-6 max-w-3xl ${align === 'center' ? 'mx-auto text-center' : ''}`}>
      <p className="theme-kicker">{kicker}</p>
      <h2 className="theme-section-title">{title}</h2>
      {description && <p className="theme-section-copy">{description}</p>}
    </div>
  );
}

export function SoonBadge({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center rounded-full border border-[rgba(241,210,133,0.3)] bg-[rgba(241,210,133,0.1)] px-2.5 py-0.5 text-[0.62rem] font-semibold uppercase tracking-[0.16em] text-rico-gold">
      {children}
    </span>
  );
}
