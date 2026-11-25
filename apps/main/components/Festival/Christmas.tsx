"use client";

import { useCallback, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { useNow } from "./format";

// Christmas dressing for /festival. All of it is decoration (hidden from assistive tech) and is switched off,
// or kept very quiet, for visitors who ask for reduced motion.

/** Small seeded generator so positions are the same on the server and the client (no Math.random while rendering). */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const FLAKES = ["❄", "❅", "❆", "•"];

/** Snow falling over the whole page. */
export function Snowfall({ count = 24 }: { count?: number }) {
  const flakes = useMemo(() => {
    const r = rng(2026);
    return Array.from({ length: count }, (_, i) => ({
      ch: FLAKES[i % FLAKES.length],
      style: {
        "--x": `${(i / count) * 100 + r() * (100 / count)}%`,
        "--s": `${0.55 + r() * 0.9}rem`,
        "--d": `${9 + r() * 11}s`,
        "--delay": `${-r() * 18}s`,
        "--drift": `${(r() - 0.5) * 120}px`,
      } as CSSProperties,
    }));
  }, [count]);

  return (
    <div className="fx-snow" aria-hidden="true">
      {flakes.map((f, i) => (
        <span key={i} className="fx-flake" style={f.style}>
          {f.ch}
        </span>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------- confetti

const COLORS = ["#ef4444", "#22c55e", "#facc15", "#ffffff", "#38bdf8", "#f472b6", "#fb923c"];
const EMOJI = ["🎁", "⭐", "❄️", "🎄", "🔔", "🍬"];

type Piece = {
  emoji: string | null;
  color: string;
  w: number;
  h: number;
  round: boolean;
  /** Where the cannon sits, as a % of the width. */
  origin: number;
  dx: number;
  rise: number;
  fall: number;
  rot: number;
  duration: number;
  delay: number;
};

function makePieces(seed: number, count: number): Piece[] {
  const r = rng(seed * 7919 + 13);
  return Array.from({ length: count }, (_, i) => {
    const fromLeft = i % 2 === 0;
    const spread = 80 + r() * 380;
    return {
      emoji: r() < 0.22 ? EMOJI[Math.floor(r() * EMOJI.length)] : null,
      color: COLORS[Math.floor(r() * COLORS.length)],
      w: 6 + Math.floor(r() * 7),
      h: 8 + Math.floor(r() * 10),
      round: r() < 0.3,
      origin: fromLeft ? 4 + r() * 6 : 90 + r() * 6,
      dx: (fromLeft ? 1 : -1) * spread,
      rise: 260 + r() * 380,
      fall: 120 + r() * 220,
      rot: (r() < 0.5 ? -1 : 1) * (240 + r() * 600),
      duration: 2.2 + r() * 1.4,
      delay: r() * 0.18,
    };
  });
}

function Burst({ id, onDone }: { id: number; onDone: (id: number) => void }) {
  const pieces = useMemo(() => makePieces(id, 64), [id]);
  const longest = pieces.reduce((m, p) => (p.duration + p.delay > m.duration + m.delay ? p : m), pieces[0]);

  return (
    <>
      {pieces.map((p, i) => (
        <motion.span
          key={i}
          className="absolute bottom-0 block"
          style={{
            left: `${p.origin}%`,
            width: p.emoji ? undefined : p.w,
            height: p.emoji ? undefined : p.h,
            backgroundColor: p.emoji ? undefined : p.color,
            borderRadius: p.round ? "50%" : 2,
            fontSize: p.emoji ? "1.25rem" : undefined,
            lineHeight: 1,
          }}
          initial={{ x: 0, y: 0, opacity: 1, rotate: 0 }}
          animate={{
            // Shot up from the corner, then drifts down: up, then back past the start line.
            x: [0, p.dx * 0.55, p.dx],
            y: [0, -p.rise, p.fall],
            opacity: [1, 1, 0],
            rotate: p.rot,
          }}
          transition={{ duration: p.duration, delay: p.delay, times: [0, 0.4, 1], ease: ["easeOut", "easeIn"] }}
          onAnimationComplete={p === longest ? () => onDone(id) : undefined}
        >
          {p.emoji}
        </motion.span>
      ))}
    </>
  );
}

const subscribeNoop = () => () => {};

/**
 * Confetti cannons in both bottom corners. `fire()` shoots a burst; one also goes off when the page opens.
 * `layer` must be rendered once, anywhere on the page.
 */
export function useConfetti() {
  const reduce = useReducedMotion();
  // False on the server and during hydration, so the first burst starts from a fresh client render.
  const mounted = useSyncExternalStore(subscribeNoop, () => true, () => false);
  const [bursts, setBursts] = useState<number[]>([1]);
  const counter = useRef(1);

  const fire = useCallback(() => {
    counter.current += 1;
    const id = counter.current;
    setBursts((b) => [...b.slice(-2), id]);
  }, []);
  const done = useCallback((id: number) => setBursts((b) => b.filter((x) => x !== id)), []);

  const layer =
    mounted && !reduce ? (
      <div className="pointer-events-none fixed inset-0 z-[60] overflow-hidden" aria-hidden="true">
        {bursts.map((id) => (
          <Burst key={id} id={id} onDone={done} />
        ))}
      </div>
    ) : null;

  return { fire, layer };
}

// ---------------------------------------------------------------- countdown

/** Christmas Day, 00:00 in Nigeria. */
const CHRISTMAS = Date.parse("2026-12-25T00:00:00+01:00");

/** "N days to Christmas", or a greeting on the day. Nothing until the clock is available on the client. */
export function ChristmasCountdown() {
  const now = useNow();
  if (!now) return null;
  const ms = CHRISTMAS - now;
  let text: string;
  if (ms > 86_400_000) text = `${Math.ceil(ms / 86_400_000).toLocaleString("en-US")} days to Christmas`;
  else if (ms > 0) text = "Christmas is tomorrow!";
  else if (now - CHRISTMAS < 86_400_000) text = "Merry Christmas! 🎅";
  else return null;
  return (
    <span className="fx-pulse inline-flex items-center gap-1.5 rounded-full border border-rose-400/50 bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-100">
      <span aria-hidden="true">🎅</span>
      {text}
    </span>
  );
}
