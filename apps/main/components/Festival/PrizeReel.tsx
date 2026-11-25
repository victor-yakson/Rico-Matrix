"use client";

import { useCallback, useState, type CSSProperties, type ReactNode } from "react";
import { endsAtFor, rewardByKey, type FestivalConfig, type FestivalMedia, type RewardDef, type RewardKey, type RewardLive } from "../../lib/festival";
import { daysLeft, fmt } from "./format";
import { OBJECTS, POSE, PhotoCard3D, Spinner } from "./Prize3D";

// The prize reel: a self-playing "trailer" for the four prizes. Each scene shows the prize as a 3D model you can spin
// (or a real photo or video when one has been added to /public/festival), with a punchy caption, how scarce it is,
// and the call to action. Story-style bars time the scenes; hovering pauses it.

const SCENE_MS = 7000;

type Scene = { key: RewardKey; accent: string; kicker: string; headline: string };

const SCENES: Scene[] = [
  { key: "iphone", accent: "#fb923c", kicker: "Grand prize", headline: "iPhone 18 Pro Max" },
  { key: "rice", accent: "#f43f5e", kicker: "Festive hamper", headline: "Rice + RicoMatrix tee" },
  { key: "oil", accent: "#fbbf24", kicker: "Kitchen hero", headline: "5 L Vegetable Oil" },
  { key: "rico", accent: "#facc15", kicker: "Easiest win", headline: "100 RICO" },
];

type Props = {
  /** The prizes with the contract's current terms applied. */
  rewards: RewardDef[];
  live?: RewardLive[];
  config?: FestivalConfig;
  media: FestivalMedia;
  now: number;
  /** The call-to-action buttons shown under each caption. */
  cta: ReactNode;
};

function Stage({ scene, media, mode }: { scene: Scene; media: FestivalMedia; mode: "3d" | "video" }) {
  const pose = POSE[scene.key];
  const m = media[scene.key];
  if (mode === "video" && m?.video) {
    return (
      <video className="fx-reel-video-frame fx-pop-in" src={m.video} poster={m.photo} autoPlay muted loop playsInline controls aria-label={`${scene.headline} video`} />
    );
  }
  return (
    <div className="fx-pop-in h-full w-full" style={{ "--fx-objscale": pose.scale } as CSSProperties}>
      <div className="fx-objscale h-full w-full">
        <Spinner speed={pose.speed} yaw={pose.yaw} pitch={pose.pitch}>
          {m?.photo ? <PhotoCard3D src={m.photo} alt={scene.headline} /> : OBJECTS[scene.key]()}
        </Spinner>
      </div>
    </div>
  );
}

export function PrizeReel({ rewards, live, config, media, now, cta }: Props) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [mode, setMode] = useState<"3d" | "video">("3d");

  const scene = SCENES[index];
  const reward = rewards.find((r) => r.key === scene.key) ?? rewardByKey(scene.key);
  const info = live?.find((l) => l.key === scene.key);
  const hasVideo = Boolean(media[scene.key]?.video);

  const go = useCallback((i: number) => {
    setIndex((i + SCENES.length) % SCENES.length);
    setMode("3d");
  }, []);

  // Left on the video, the reel stays put until the viewer is done.
  const hold = paused || mode === "video";

  const taken = info?.eligible ?? 0;
  const urgency =
    reward.cap === null
      ? "No limit"
      : taken > 0
        ? `🔥 ${fmt(Math.max(0, reward.cap - taken))} left`
        : `🎁 ${fmt(reward.cap)} to win`;
  const left = config ? daysLeft(endsAtFor(reward, config), now) : "";

  return (
    <div
      className="fx-reel"
      style={{ "--fx-accent": scene.accent } as CSSProperties}
      role="group"
      aria-roledescription="carousel"
      aria-label="Festival prizes"
      onPointerEnter={() => setPaused(true)}
      onPointerLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      {media.reel && <video className="fx-reel-video" src={media.reel} autoPlay muted loop playsInline aria-hidden="true" />}

      <div className="fx-reel-top">
        <div className="flex gap-1.5" role="tablist" aria-label="Choose a prize">
          {SCENES.map((s, i) => (
            <button key={s.key} type="button" role="tab" aria-selected={i === index} aria-label={rewardByKey(s.key).title} onClick={() => go(i)} className={`fx-seg ${i < index ? "done" : ""} ${i === index ? "active" : ""}`}>
              {i === index ? (
                <i
                  key={`${index}-${mode}`}
                  style={{ animationDuration: `${SCENE_MS}ms`, animationPlayState: hold ? "paused" : "running" }}
                  onAnimationEnd={() => go(index + 1)}
                />
              ) : (
                <i />
              )}
            </button>
          ))}
        </div>
        <div className="mt-2.5 flex items-center justify-between text-[0.7rem] font-semibold uppercase tracking-[0.16em] text-white/80">
          <span>{String(index + 1).padStart(2, "0")} / {String(SCENES.length).padStart(2, "0")}</span>
          {hasVideo && (
            <span className="flex gap-1 rounded-full border border-white/20 p-0.5 normal-case tracking-normal">
              {(["3d", "video"] as const).map((m) => (
                <button key={m} type="button" onClick={() => setMode(m)} className={`rounded-full px-2.5 py-1 text-[0.7rem] ${mode === m ? "bg-white text-black" : "text-white/80"}`}>
                  {m === "3d" ? "🧊 3D" : "▶ Video"}
                </button>
              ))}
            </span>
          )}
        </div>
      </div>

      <div className="fx-reel-stage" key={`${scene.key}-${mode}`}>
        <span className="fx-reel-floor" aria-hidden="true" />
        {["12%|18%", "86%|26%", "8%|66%", "90%|70%", "50%|6%"].map((p, i) => {
          const [x, y] = p.split("|");
          return (
            <span key={i} className="fx-spark" aria-hidden="true" style={{ left: x, top: y, "--delay": `${i * 0.45}s` } as CSSProperties}>
              ✦
            </span>
          );
        })}
        <Stage scene={scene} media={media} mode={mode} />
        <button type="button" className="fx-reel-arrow left-2" aria-label="Previous prize" onClick={() => go(index - 1)}>
          ‹
        </button>
        <button type="button" className="fx-reel-arrow right-2" aria-label="Next prize" onClick={() => go(index + 1)}>
          ›
        </button>
      </div>

      <div className="fx-reel-caption" key={`cap-${scene.key}`} aria-live="polite">
        <p className="fx-rise text-xs font-bold uppercase tracking-[0.2em]" style={{ "--d": "0s", color: scene.accent } as CSSProperties}>
          {scene.kicker}
        </p>
        <h2 className="fx-rise mt-1 text-3xl font-bold leading-[1.05] tracking-tight text-white sm:text-4xl" style={{ "--d": ".06s" } as CSSProperties}>
          {scene.headline}
        </h2>
        <p className="fx-rise mt-1.5 text-sm text-white/70" style={{ "--d": ".12s" } as CSSProperties}>
          Refer <b className="text-white">{fmt(reward.target)}</b> {reward.target === 1 ? "friend" : "friends"}
        </p>
        <div className="fx-rise mt-3 flex flex-wrap gap-2" style={{ "--d": ".18s" } as CSSProperties}>
          <span className="fx-pill">{urgency}</span>
          {left && <span className="fx-pill">⏳ {left}</span>}
        </div>
        <div className="fx-rise mt-4" style={{ "--d": ".24s" } as CSSProperties}>
          {cta}
        </div>
      </div>
    </div>
  );
}
