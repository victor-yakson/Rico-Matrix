"use client";

import { REWARDS } from "../../lib/festival";

const ITEMS = REWARDS.map((r) => `${r.emoji} ${r.title}`);

/** A slow ticker of everything that can be won. Hidden from assistive tech; still for reduced motion. */
export function Marquee() {
  const group = [...ITEMS, ...ITEMS].map((t, i) => <span key={i}>{t} ✦</span>);
  return (
    <div className="fx-marquee" aria-hidden="true">
      <div className="fx-marquee-track">
        <div className="flex">{group}</div>
        <div className="flex">{group}</div>
      </div>
    </div>
  );
}
