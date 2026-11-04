'use client';

import type { MouseEvent, ReactNode } from 'react';
import { animate, motion, useInView, useReducedMotion } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';

// Fades content up as it scrolls into view; static for reduced motion.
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
      initial={{ opacity: 0, y: 22 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-60px' }}
      transition={{ duration: 0.55, delay, ease: [0.22, 1, 0.36, 1] }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

// Glass card whose highlight follows the cursor.
export function SpotCard({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  const onMove = (e: MouseEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty('--mx', `${e.clientX - r.left}px`);
    e.currentTarget.style.setProperty('--my', `${e.clientY - r.top}px`);
  };
  return (
    <div onMouseMove={onMove} className={`tk-card ${className}`}>
      {children}
    </div>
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
    <Reveal className={`mb-6 max-w-3xl md:mb-10 ${align === 'center' ? 'mx-auto text-center' : ''}`}>
      <p className="tk-kicker">{kicker}</p>
      <h2 className="tk-display mt-4 text-3xl font-semibold leading-[1.05] text-white sm:text-4xl md:text-5xl">
        {title}
      </h2>
      {description && (
        <p className="mt-3 text-[0.95rem] leading-relaxed text-slate-400 md:mt-4 md:text-base">{description}</p>
      )}
    </Reveal>
  );
}

export function SoonBadge({ children }: { children: ReactNode }) {
  return (
    <span className="tk-mono inline-flex items-center gap-2 rounded-full border border-[rgba(241,210,133,0.35)] bg-[rgba(241,210,133,0.08)] px-3 py-1 text-[0.62rem] font-medium uppercase tracking-[0.18em] text-[var(--tk-gold)]">
      <span className="tk-live-dot !h-1.5 !w-1.5 !bg-[var(--tk-gold)]" />
      {children}
    </span>
  );
}

// Counts up to `to` the first time it scrolls into view.
export function CountUp({
  to,
  prefix = '',
  suffix = '',
  decimals = 0,
  className,
}: {
  to: number;
  prefix?: string;
  suffix?: string;
  decimals?: number;
  className?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: '-40px' });
  const reduce = useReducedMotion();
  const [value, setValue] = useState(0);
  const shown = reduce ? to : value;

  useEffect(() => {
    if (!inView || reduce) return;
    const controls = animate(0, to, { duration: 1.5, ease: 'easeOut', onUpdate: setValue });
    return () => controls.stop();
  }, [inView, to, reduce]);

  return (
    <span ref={ref} className={className}>
      {prefix}
      {shown.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}
      {suffix}
    </span>
  );
}
