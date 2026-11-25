"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useReducedMotion } from "framer-motion";
import type { RewardKey } from "../../lib/festival";

// Real 3D, no WebGL: every object is a stack of thin slices along the Z axis, so it has true thickness and
// rounded edges, and the browser's own 3D compositor spins it. Drag to turn it, hover to tilt it, or leave it
// to turn by itself. These are illustrated models, not photographs: real photos dropped into /public/festival
// replace them (see PhotoCard3D).

// ---------------------------------------------------------------- the turntable

type SpinnerProps = {
  children: ReactNode;
  /** Degrees per second while idle. */
  speed?: number;
  /** Starting yaw in degrees. */
  yaw?: number;
  /** Resting pitch in degrees (negative looks down on the object). */
  pitch?: number;
};

/**
 * Turntable. Auto-spins, follows the pointer with a tilt, and can be dragged around. The rotation is written straight
 * to the element every frame (no React renders), and the loop stops while the stage is off screen.
 */
export function Spinner({ children, speed = 22, yaw = -28, pitch = -9 }: SpinnerProps) {
  const reduce = useReducedMotion();
  const root = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const s = useRef({ ry: yaw, rx: pitch, tx: pitch, vy: 0, dragging: false, lastX: 0, visible: true, hover: false });

  useEffect(() => {
    const el = root.current;
    const obj = body.current;
    if (!el || !obj) return;
    const st = s.current;
    let raf = 0;
    let last = performance.now();

    const apply = () => {
      obj.style.transform = `rotateX(${st.rx.toFixed(2)}deg) rotateY(${st.ry.toFixed(2)}deg)`;
    };
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (st.visible) {
        if (!st.dragging) {
          // Keep any fling going, easing it back to the idle turn.
          st.vy += ((reduce ? 0 : speed) - st.vy) * Math.min(1, dt * 2.2);
          st.ry += st.vy * dt;
        }
        st.rx += (st.tx - st.rx) * Math.min(1, dt * 7);
        apply();
      }
      raf = requestAnimationFrame(tick);
    };
    apply();
    raf = requestAnimationFrame(tick);

    const io = new IntersectionObserver(([e]) => {
      st.visible = e.isIntersecting;
      last = performance.now();
    });
    io.observe(el);
    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
    };
  }, [reduce, speed]);

  const down = (e: React.PointerEvent) => {
    const st = s.current;
    st.dragging = true;
    st.lastX = e.clientX;
    st.vy = 0;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const move = (e: React.PointerEvent) => {
    const st = s.current;
    const box = (e.currentTarget as HTMLElement).getBoundingClientRect();
    if (st.dragging) {
      const dx = e.clientX - st.lastX;
      st.lastX = e.clientX;
      st.ry += dx * 0.7;
      st.vy = dx * 40; // fling speed (deg/s) once released
    }
    // Look up or down at it as the pointer moves over the stage.
    st.tx = pitch + ((e.clientY - box.top) / box.height - 0.5) * -22;
  };
  const up = (e: React.PointerEvent) => {
    s.current.dragging = false;
    (e.currentTarget as HTMLElement).releasePointerCapture?.(e.pointerId);
  };
  const leave = () => {
    s.current.tx = pitch;
  };

  return (
    <div
      ref={root}
      className="fx3-stage"
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onPointerLeave={leave}
      role="img"
      aria-label="3D model of the prize. Drag to turn it."
    >
      <div ref={body} className="fx3-body">
        {children}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- building blocks

const slice = (z: number, extra?: CSSProperties): CSSProperties => ({ position: "absolute", inset: 0, transform: `translateZ(${z}px)`, ...extra });

/** A sized 3D box whose children are positioned in its own space. */
function Obj({ w, h, children, style }: { w: number; h: number; children: ReactNode; style?: CSSProperties }) {
  return (
    <div className="fx3-obj" style={{ width: w, height: h, marginLeft: -w / 2, marginTop: -h / 2, ...style }}>
      {children}
    </div>
  );
}

/** `count` copies of a shape stacked from -depth/2 to +depth/2. `scale(t)` (t from -1 to 1) bulges the middle. */
function Stack({
  count,
  depth,
  scale,
  shape,
  front,
  back,
}: {
  count: number;
  depth: number;
  scale?: (t: number) => number;
  shape: (i: number) => CSSProperties;
  /** Drawn on the front-most slice, so it takes that slice's size. */
  front?: ReactNode;
  /** Drawn on the back-most slice, facing backwards so it reads correctly from behind. */
  back?: ReactNode;
}) {
  return (
    <>
      {Array.from({ length: count }, (_, i) => {
        const t = count === 1 ? 0 : (i / (count - 1)) * 2 - 1;
        const z = t * (depth / 2);
        const k = scale ? scale(t) : 1;
        return (
          <div key={i} style={slice(z, { ...shape(i), transform: `translateZ(${z}px) scale(${k})` })}>
            {i === count - 1 ? front : null}
            {i === 0 && back ? <div style={{ position: "absolute", inset: 0, transform: "rotateY(180deg) translateZ(0.6px)" }}>{back}</div> : null}
          </div>
        );
      })}
    </>
  );
}

// ---------------------------------------------------------------- iPhone 18 Pro Max

const TITANIUM = "linear-gradient(135deg, #f0b27a 0%, #d68a4a 38%, #f6c79a 52%, #c77a3a 78%, #e29a5c 100%)";

function Lens({ x, y }: { x: number; y: number }) {
  return (
    <span
      style={{
        position: "absolute",
        left: x,
        top: y,
        width: 28,
        height: 28,
        borderRadius: "50%",
        background: "radial-gradient(circle at 35% 30%, #5b6b8c 0, #1b2236 28%, #07090f 62%)",
        border: "3px solid #3a3a3f",
        boxShadow: "inset 0 0 0 2px #15151a, 0 1px 2px rgba(0,0,0,.6)",
      }}
    />
  );
}

export function Phone3D() {
  const W = 150;
  const H = 310;
  const D = 15;
  const R = 30;
  const N = 11;
  return (
    <Obj w={W} h={H}>
      <Stack
        count={N}
        depth={D}
        shape={(i) => ({
          borderRadius: R,
          background: TITANIUM,
          boxShadow: i === 0 || i === N - 1 ? "inset 0 0 0 1.5px rgba(0,0,0,.35)" : "inset 0 0 0 1px rgba(0,0,0,.18)",
        })}
        front={
          <div style={{ position: "absolute", inset: 3.5, borderRadius: R - 3.5, background: "#050505" }}>
            <div
              style={{
                position: "absolute",
                inset: 4,
                borderRadius: R - 7,
                overflow: "hidden",
                background:
                  "radial-gradient(circle at 25% 12%, rgba(239,68,68,.85), transparent 46%), radial-gradient(circle at 85% 88%, rgba(22,163,74,.85), transparent 52%), linear-gradient(165deg, #2a0a12, #06190f 70%)",
                color: "#fff",
                textAlign: "center",
              }}
            >
              {/* Dynamic Island */}
              <span style={{ position: "absolute", top: 8, left: "50%", width: 50, height: 15, marginLeft: -25, borderRadius: 9, background: "#000" }} />
              <p style={{ position: "absolute", top: 34, left: 0, right: 0, fontSize: 9, opacity: 0.85, letterSpacing: 0.4 }}>Friday, 25 December</p>
              <p style={{ position: "absolute", top: 44, left: 0, right: 0, fontSize: 54, fontWeight: 600, lineHeight: 1, letterSpacing: -2 }}>12:25</p>
              <p style={{ position: "absolute", top: 118, left: 0, right: 0, fontSize: 30 }}>🎄</p>
              <div
                style={{
                  position: "absolute",
                  left: 12,
                  right: 12,
                  top: 168,
                  padding: "9px 8px",
                  borderRadius: 16,
                  background: "rgba(255,255,255,.16)",
                  backdropFilter: "blur(6px)",
                  fontSize: 10,
                  lineHeight: 1.35,
                }}
              >
                <b style={{ display: "block", fontSize: 12 }}>🎁 You won!</b>
                iPhone 18 Pro Max
                <br />
                from RicoMatrix
              </div>
              <span style={{ position: "absolute", bottom: 7, left: "50%", width: 54, height: 4, marginLeft: -27, borderRadius: 3, background: "rgba(255,255,255,.85)" }} />
              {/* glass reflection */}
              <span style={{ position: "absolute", inset: 0, background: "linear-gradient(118deg, rgba(255,255,255,.22) 0%, rgba(255,255,255,0) 34%)" }} />
            </div>
          </div>
        }
      />
      {/* side buttons */}
      {[
        { x: -W / 2, y: 62, h: 22 },
        { x: -W / 2, y: 98, h: 38 },
        { x: -W / 2, y: 146, h: 38 },
        { x: W / 2, y: 110, h: 58 },
      ].map((b, i) => (
        <span
          key={i}
          style={{
            position: "absolute",
            left: W / 2 + b.x - 0,
            top: b.y,
            width: D * 0.62,
            height: b.h,
            marginLeft: -D * 0.31,
            borderRadius: 3,
            background: "linear-gradient(90deg, #b8672a, #f0b27a, #b8672a)",
            transform: "rotateY(90deg)",
            transformOrigin: "center",
          }}
        />
      ))}
      {/* back glass with the camera plate (drawn facing backwards so it reads correctly from behind) */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          borderRadius: R,
          background: "linear-gradient(160deg, #e9a76a 0%, #cf8040 55%, #e8a165 100%)",
          transform: `rotateY(180deg) translateZ(${D / 2 + 0.6}px)`,
        }}
      >
        {[0, 1, 2].map((k) => (
          <span
            key={k}
            style={{
              position: "absolute",
              left: 11,
              top: 11,
              width: 76,
              height: 76,
              borderRadius: 20,
              background: "linear-gradient(145deg, #f5c595, #cf8040)",
              boxShadow: "0 0 0 1px rgba(0,0,0,.25)",
              transform: `translateZ(${k * 1.4}px)`,
            }}
          />
        ))}
        <div style={{ position: "absolute", left: 11, top: 11, width: 76, height: 76, transform: "translateZ(4px)" }}>
          <Lens x={6} y={6} />
          <Lens x={42} y={6} />
          <Lens x={24} y={40} />
          <span style={{ position: "absolute", left: 54, top: 46, width: 9, height: 9, borderRadius: "50%", background: "#fff6d8", boxShadow: "0 0 4px #fff" }} />
        </div>
        <span style={{ position: "absolute", left: 0, right: 0, bottom: 26, textAlign: "center", fontSize: 11, letterSpacing: 3, fontWeight: 600, color: "rgba(60,25,5,.6)" }}>iPhone</span>
      </div>
    </Obj>
  );
}

/** Plain back-of-pack panel: what it is, a net weight line and a barcode. */
function BackPanel({ top, title, lines, accent }: { top: number; title: string; lines: string[]; accent: string }) {
  return (
    <div style={{ position: "absolute", left: 14, right: 14, top, bottom: 16, borderRadius: 10, background: "#fffaf0", border: `2px solid ${accent}`, textAlign: "center", overflow: "hidden", color: "#3b2a14" }}>
      <p style={{ margin: 0, padding: "5px 0", background: accent, color: "#fff", fontSize: 9, letterSpacing: 2, fontWeight: 700 }}>{title}</p>
      {lines.map((l) => (
        <p key={l} style={{ margin: "6px 6px 0", fontSize: 8.5, lineHeight: 1.3 }}>
          {l}
        </p>
      ))}
      <span style={{ position: "absolute", left: 16, right: 16, bottom: 10, height: 26, background: "repeating-linear-gradient(90deg, #1c1917 0 2px, transparent 2px 4px, #1c1917 4px 5px, transparent 5px 8px, #1c1917 8px 11px, transparent 11px 13px)" }} />
    </div>
  );
}

// ---------------------------------------------------------------- 25 kg rice + T-shirt

function Grain({ r, x, y }: { r: number; x: number; y: number }) {
  return <ellipse cx={x} cy={y} rx={3.4} ry={7} fill="#f3e3a6" stroke="#b08a2e" strokeWidth={0.8} transform={`rotate(${r} ${x} ${y})`} />;
}

function RiceLabel() {
  return (
    <div style={{ position: "absolute", inset: 0 }}>
      {/* stitched top seam */}
      <div style={{ position: "absolute", top: 0, left: 0, right: 0, height: 26, background: "linear-gradient(#cdbf9d, #e5d9ba)", borderBottom: "2px dashed rgba(90,60,20,.55)" }} />
      <div style={{ position: "absolute", left: 14, right: 14, top: 40, bottom: 18, borderRadius: 10, background: "#fffaf0", border: "2px solid #7a1d1d", boxShadow: "inset 0 0 0 3px #fffaf0, inset 0 0 0 4px rgba(122,29,29,.45)", textAlign: "center", overflow: "hidden" }}>
        <p style={{ margin: 0, padding: "5px 0", background: "#b91c1c", color: "#fff", fontSize: 9, letterSpacing: 2.5, fontWeight: 700 }}>RICOMATRIX</p>
        <svg viewBox="0 0 120 56" width="100%" height={56} aria-hidden="true">
          <path d="M60 54 C58 40 60 24 62 8" stroke="#3f7d20" strokeWidth={2.4} fill="none" />
          {[0, 1, 2, 3, 4].map((k) => (
            <path key={k} d={`M${61 - k * 0.4} ${44 - k * 8} q${-18 - k} ${-6} ${-26 + k * 2} ${-2 - k}`} stroke="#4f9a2a" strokeWidth={2} fill="none" />
          ))}
          <Grain r={-18} x={66} y={10} />
          <Grain r={14} x={72} y={20} />
          <Grain r={-10} x={56} y={16} />
          <Grain r={20} x={78} y={32} />
          <Grain r={-24} x={50} y={30} />
        </svg>
        <p style={{ margin: "-2px 0 0", fontFamily: "Georgia, serif", fontWeight: 800, fontSize: 40, lineHeight: 1, color: "#14532d", letterSpacing: 1 }}>RICE</p>
        <p style={{ margin: "2px 0 0", fontSize: 8.5, letterSpacing: 1.6, fontWeight: 700, color: "#7a1d1d" }}>LONG GRAIN PREMIUM</p>
        <span style={{ position: "absolute", right: 7, bottom: 7, width: 44, height: 44, borderRadius: "50%", background: "radial-gradient(circle at 35% 30%, #fde68a, #d99a10)", border: "2px solid #8a5a00", display: "grid", placeItems: "center", fontWeight: 800, fontSize: 13, lineHeight: 1, color: "#4a2c00", transform: "rotate(-10deg)" }}>
          25
          <br />
          <span style={{ fontSize: 9 }}>KG</span>
        </span>
        <span style={{ position: "absolute", left: 8, bottom: 8, fontSize: 18 }}>🎄</span>
      </div>
    </div>
  );
}

const SHIRT_CLIP = "polygon(33% 0, 41% 7%, 50% 12%, 59% 7%, 67% 0, 100% 21%, 88% 43%, 77% 34%, 77% 100%, 23% 100%, 23% 34%, 12% 43%, 0 21%)";

/** The RicoMatrix T-shirt: black, with the real wordmark printed on the chest. */
function Shirt() {
  const W = 150;
  const H = 140;
  const N = 6;
  return (
    <Obj w={W} h={H} style={{ left: -104, top: 128, marginLeft: 0, marginTop: 0, transform: "translateZ(42px) rotateY(12deg) rotateZ(-7deg)" }}>
      <Stack
        count={N}
        depth={7}
        shape={() => ({ background: "linear-gradient(160deg, #34343b, #0e0e11 60%, #1b1b20)", clipPath: SHIRT_CLIP })}
        front={
          <div style={{ position: "absolute", inset: 0 }}>
            {/* collar rib */}
            <span style={{ position: "absolute", left: "39%", width: "22%", top: "-1%", height: 14, borderRadius: "0 0 60% 60%", background: "#050507", boxShadow: "inset 0 -2px 0 rgba(255,255,255,.12)" }} />
            {/* real wordmark print */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/card/logo-wordmark.png" alt="" draggable={false} style={{ position: "absolute", left: "27%", top: 42, width: "46%", height: "auto", display: "block" }} />
            <span style={{ position: "absolute", inset: 0, background: "linear-gradient(120deg, rgba(255,255,255,.14), rgba(255,255,255,0) 40%)" }} />
          </div>
        }
      />
    </Obj>
  );
}

export function RiceBag3D() {
  const W = 170;
  const H = 232;
  return (
    <Obj w={W} h={H} style={{ transform: "translateX(26px)" }}>
      <Stack
        count={14}
        depth={50}
        scale={(t) => 1 - 0.13 * t * t}
        shape={(i) => ({
          borderRadius: "12px 12px 16px 16px",
          background: "linear-gradient(90deg, #d9cba9 0%, #f1e7cb 30%, #f6efd8 55%, #e6dab9 80%, #cdbf9d 100%)",
          boxShadow: `inset 0 0 0 1px rgba(110,80,30,${i === 0 || i === 13 ? 0.4 : 0.18})`,
        })}
        front={<RiceLabel />}
        back={<BackPanel top={40} title="RICOMATRIX FESTIVAL 2026" accent="#b91c1c" lines={["Premium long grain rice", "Net weight 25 kg", "Store in a cool, dry place", "Thank you for building with us 🎄"]} />}
      />
      <Shirt />
    </Obj>
  );
}

// ---------------------------------------------------------------- 5 L vegetable oil

function OilLabel() {
  return (
    <div style={{ position: "absolute", inset: 0 }}>
      <div style={{ position: "absolute", left: 13, right: 13, top: 36, bottom: 14, borderRadius: 14, background: "#fffdf5", textAlign: "center", boxShadow: "0 0 0 3px rgba(120,53,15,.35)", overflow: "hidden" }}>
        <p style={{ margin: 0, padding: "4px 0", background: "#15803d", color: "#fff", fontSize: 8.5, letterSpacing: 2, fontWeight: 700 }}>RICOMATRIX</p>
        <p style={{ margin: "5px 0 0", fontSize: 26, lineHeight: 1 }}>🌻</p>
        <p style={{ margin: "3px 0 0", fontFamily: "Georgia, serif", fontWeight: 800, fontSize: 15, lineHeight: 1.05, color: "#78350f" }}>
          VEGETABLE
          <br />
          OIL
        </p>
        <span style={{ display: "inline-block", marginTop: 6, padding: "2px 14px", borderRadius: 999, background: "#dc2626", color: "#fff", fontWeight: 800, fontSize: 14 }}>5 L</span>
        <p style={{ margin: "4px 0 0", fontSize: 7.5, letterSpacing: 1.3, color: "#92400e" }}>100% PURE</p>
      </div>
    </div>
  );
}

export function Oil3D() {
  const W = 150;
  const H = 196;
  const D = 70;
  return (
    <Obj w={W} h={H}>
      <Stack
        count={14}
        depth={D}
        scale={(t) => 1 - 0.05 * t * t}
        shape={(i) => ({
          borderRadius: "14px 14px 18px 18px",
          background: "linear-gradient(90deg, #d97706 0%, #fbbf24 26%, #fde68a 46%, #f59e0b 72%, #c2670a 100%)",
          boxShadow: `inset 0 0 0 1px rgba(120,53,15,${i === 0 || i === 13 ? 0.45 : 0.15})`,
        })}
        front={<OilLabel />}
        back={<BackPanel top={40} title="RICOMATRIX FESTIVAL 2026" accent="#15803d" lines={["100% pure vegetable oil", "Net volume 5 litres", "Keep away from heat", "Merry Christmas 🎅"]} />}
      />
      {/* top face */}
      <div style={{ position: "absolute", left: 0, top: 0, width: W * 0.94, height: D * 0.94, marginLeft: W * 0.03, borderRadius: 10, background: "linear-gradient(90deg, #f59e0b, #fde68a, #f59e0b)", transform: `translateZ(${-D * 0.47}px) rotateX(90deg)`, transformOrigin: "50% 0" }} />
      {/* cap: a short upright cylinder */}
      <Obj w={26} h={26} style={{ left: 27, top: -20, marginLeft: 0, marginTop: 0, transform: "rotateX(90deg)" }}>
        <Stack count={7} depth={14} shape={() => ({ borderRadius: "50%", background: "radial-gradient(circle at 35% 30%, #ef4444, #991b1b)" })} />
      </Obj>
      {/* handle */}
      <Obj w={62} h={48} style={{ left: 72, top: -42, marginLeft: 0, marginTop: 0 }}>
        <Stack count={5} depth={14} shape={() => ({ borderRadius: 18, border: "9px solid #dc2626", borderBottomColor: "transparent", background: "transparent" })} />
      </Obj>
    </Obj>
  );
}

// ---------------------------------------------------------------- RICO coin

export function Coin3D() {
  const S = 190;
  const D = 16;
  const N = 12;
  const face = (back: boolean): CSSProperties => ({
    position: "absolute",
    inset: 0,
    borderRadius: "50%",
    backgroundImage: "url(/festival/rico-coin-face.webp)",
    backgroundSize: "100% 100%",
    boxShadow: "0 0 0 1px rgba(0,0,0,.35)",
    transform: back ? `rotateY(180deg) translateZ(${D / 2 + 0.6}px)` : `translateZ(${D / 2 + 0.6}px)`,
  });
  return (
    <Obj w={S} h={S}>
      <Stack
        count={N}
        depth={D}
        shape={(i) => ({
          borderRadius: "50%",
          background: i % 2 ? "linear-gradient(135deg, #fde68a, #b8860b)" : "linear-gradient(135deg, #f5c542, #8a6508)",
        })}
      />
      <div style={face(false)} />
      <div style={face(true)} />
    </Obj>
  );
}

// ---------------------------------------------------------------- real photo, in 3D

/** A real photo of the prize as a thick glossy card, for photos dropped into /public/festival. Takes the photo's own shape. */
export function PhotoCard3D({ src, alt }: { src: string; alt: string }) {
  const [ratio, setRatio] = useState(1); // height / width, known once the image has loaded
  const W = 290;
  const H = Math.round(W * Math.min(1.4, Math.max(0.7, ratio)));
  const D = 10;
  return (
    <Obj w={W} h={H}>
      <Stack
        count={7}
        depth={D}
        shape={() => ({ borderRadius: 22, background: "linear-gradient(135deg, #fde68a, #a16207)" })}
        front={
          <div style={{ position: "absolute", inset: 5, borderRadius: 18, overflow: "hidden", background: "#0a0a0c" }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={src}
              alt={alt}
              draggable={false}
              onLoad={(e) => {
                const i = e.currentTarget;
                if (i.naturalWidth) setRatio(i.naturalHeight / i.naturalWidth);
              }}
              style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
            />
            <span style={{ position: "absolute", inset: 0, background: "linear-gradient(115deg, rgba(255,255,255,.22) 0%, rgba(255,255,255,0) 36%)" }} />
          </div>
        }
      />
      <div style={{ position: "absolute", inset: 0, borderRadius: 22, background: "linear-gradient(160deg, #1a1a1f, #0a0a0c)", border: "5px solid #b8860b", display: "grid", placeItems: "center", transform: `rotateY(180deg) translateZ(${D / 2 + 0.6}px)` }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/card/logo-wordmark.png" alt="" draggable={false} style={{ width: "58%", height: "auto" }} />
      </div>
    </Obj>
  );
}

// ---------------------------------------------------------------- one object per prize

export const OBJECTS: Record<RewardKey, () => ReactNode> = {
  rico: () => <Coin3D />,
  oil: () => <Oil3D />,
  rice: () => <RiceBag3D />,
  iphone: () => <Phone3D />,
};

/** Resting pose per prize: how fast it turns and the angle it is first seen at. */
export const POSE: Record<RewardKey, { speed: number; yaw: number; pitch: number; scale: number }> = {
  iphone: { speed: 26, yaw: -30, pitch: -8, scale: 1.12 },
  rice: { speed: 20, yaw: -24, pitch: -10, scale: 1.0 },
  oil: { speed: 22, yaw: -28, pitch: -12, scale: 1.08 },
  rico: { speed: 34, yaw: -20, pitch: -6, scale: 1.15 },
};
