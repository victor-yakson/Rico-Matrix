"use client";

import { motion, useReducedMotion } from "framer-motion";
import { EVENT } from "../../lib/event";
import { useEventCountdown } from "./useEventCountdown";

const pad = (n: number) => String(n).padStart(2, "0");

function Tile({ value, label }: { value: string; label: string }) {
  return (
    <div className="flex flex-col items-center gap-1.5">
      <div className="flex h-[4.1rem] w-[3.7rem] items-center justify-center rounded-[12px] border border-[#ffe2a1]/70 bg-gradient-to-b from-[#ffe2a1] via-[#f1d285] to-[#c98f2e] font-serif text-[2.1rem] font-bold tabular-nums text-[#120d04] shadow-[inset_0_1px_0_rgba(255,255,255,0.35),0_12px_28px_-10px_rgba(0,0,0,0.8)] sm:h-20 sm:w-20 sm:text-5xl">
        {value}
      </div>
      <span className="text-[0.6rem] font-bold uppercase tracking-[0.2em] text-[#e6bd62]">{label}</span>
    </div>
  );
}

/** Live countdown to gala day. Renders nothing until the clock is available on the client. */
export function GalaCountdown({ startsAt }: { startsAt: number }) {
  const c = useEventCountdown(startsAt);
  if (!c) return <div className="h-[6.2rem] sm:h-[7.5rem]" aria-hidden="true" />;
  if (c.started) {
    return (
      <p className="font-serif text-3xl font-semibold text-yellow-200 sm:text-4xl">It is gala day! 🎉</p>
    );
  }
  return (
    <div className="flex items-start justify-center gap-2 sm:gap-3" role="timer" aria-label={`${c.days} days, ${c.hours} hours, ${c.minutes} minutes to go`}>
      <Tile value={pad(c.days)} label="Days" />
      <Tile value={pad(c.hours)} label="Hours" />
      <Tile value={pad(c.minutes)} label="Mins" />
      <Tile value={pad(c.seconds)} label="Secs" />
    </div>
  );
}

const PRIZE_LINE = [...EVENT.grandPrizes, ...EVENT.morePrizes];

/** A slow scrolling ribbon of everything that can be won. Static (and wrapped) for reduced motion. */
export function PrizeRibbon() {
  const reduce = useReducedMotion();
  const items = PRIZE_LINE.map((p) => (
    <span key={p.title} className="flex shrink-0 items-center gap-2 px-5 text-sm font-semibold uppercase tracking-[0.14em] text-yellow-100">
      <span aria-hidden="true" className="text-xl">{p.icon}</span>
      {p.title}
      <span aria-hidden="true" className="pl-5 text-yellow-500/60">✦</span>
    </span>
  ));

  if (reduce) {
    return <div className="flex flex-wrap justify-center gap-y-2 border-y border-yellow-500/20 bg-yellow-500/[0.05] py-3">{items}</div>;
  }
  return (
    <div className="overflow-hidden border-y border-yellow-500/20 bg-yellow-500/[0.05] py-3" aria-label="Prizes to be won">
      <motion.div className="flex w-max" animate={{ x: ["0%", "-50%"] }} transition={{ duration: 32, ease: "linear", repeat: Infinity }}>
        <div className="flex">{items}</div>
        <div className="flex" aria-hidden="true">{items}</div>
      </motion.div>
    </div>
  );
}

const FLOATERS = [
  { icon: "📱", left: "6%", top: "14%", size: "text-4xl", delay: 0 },
  { icon: "✈️", left: "86%", top: "10%", size: "text-4xl", delay: 0.8 },
  { icon: "☀️", left: "10%", top: "70%", size: "text-3xl", delay: 1.4 },
  { icon: "🎁", left: "88%", top: "66%", size: "text-3xl", delay: 0.4 },
  { icon: "✨", left: "50%", top: "4%", size: "text-2xl", delay: 1.1 },
];

/** Prize emojis drifting around the hero. Hidden from assistive tech, still for reduced motion. */
export function FloatingPrizes() {
  const reduce = useReducedMotion();
  return (
    <div className="pointer-events-none absolute inset-0 hidden sm:block" aria-hidden="true">
      {FLOATERS.map((f) => (
        <motion.span
          key={f.icon}
          className={`absolute ${f.size} opacity-80 drop-shadow-[0_0_14px_rgba(250,204,21,0.45)]`}
          style={{ left: f.left, top: f.top }}
          animate={reduce ? undefined : { y: [0, -14, 0], rotate: [-6, 6, -6] }}
          transition={{ duration: 5 + f.delay, repeat: Infinity, ease: "easeInOut", delay: f.delay }}
        >
          {f.icon}
        </motion.span>
      ))}
    </div>
  );
}

const COLORS = ["#facc15", "#fbbf24", "#f59e0b", "#fde68a", "#ffffff", "#fb7185"];
// Fixed spread so the burst is the same every time (no random values during render).
const PIECES = Array.from({ length: 36 }, (_, i) => ({
  x: Math.cos(i * 2.4) * (40 + (i % 6) * 22),
  fall: 220 + (i % 7) * 40,
  rot: (i % 2 ? 1 : -1) * (180 + i * 14),
  left: 8 + ((i * 37) % 84),
  color: COLORS[i % COLORS.length],
  delay: (i % 9) * 0.04,
  w: 6 + (i % 3) * 3,
}));

/** One short burst of confetti when a reservation is confirmed. */
export function Confetti() {
  const reduce = useReducedMotion();
  if (reduce) return null;
  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 z-10 h-0" aria-hidden="true">
      {PIECES.map((p, i) => (
        <motion.span
          key={i}
          className="absolute block rounded-[2px]"
          style={{ left: `${p.left}%`, top: -8, width: p.w, height: p.w * 1.6, backgroundColor: p.color }}
          initial={{ y: 0, x: 0, opacity: 1, rotate: 0 }}
          animate={{ y: p.fall, x: p.x, opacity: [1, 1, 0], rotate: p.rot }}
          transition={{ duration: 1.9, delay: p.delay, ease: "easeOut" }}
        />
      ))}
    </div>
  );
}
