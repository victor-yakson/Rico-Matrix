"use client";

import { useRef, useState } from "react";

// The account's royalty card (rendered server-side by /api/lookup/card) with a holographic tilt,
// plus download and share for marketing. The same PNG is the link preview for shared lookup URLs.
export function RoyaltyTradingCard({ address, licenseId }: { address: string; licenseId: number }) {
  const src = `/api/lookup/card?address=${address}`;
  const ref = useRef<HTMLDivElement>(null);
  const [tilt, setTilt] = useState({ x: 0, y: 0, px: 50, py: 50, active: false });
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState<"download" | "share" | null>(null);
  const [note, setNote] = useState<string | null>(null);

  const flash = (text: string) => {
    setNote(text);
    setTimeout(() => setNote(null), 1800);
  };

  const onMove = (e: React.PointerEvent) => {
    const rect = ref.current?.getBoundingClientRect();
    if (!rect) return;
    const px = ((e.clientX - rect.left) / rect.width) * 100;
    const py = ((e.clientY - rect.top) / rect.height) * 100;
    setTilt({ x: (50 - py) / 5, y: (px - 50) / 5, px, py, active: true });
  };

  const fileName = `ricomatrix-royalty-card-${licenseId}.png`;
  const fetchCard = async () => {
    const res = await fetch(src);
    if (!res.ok) throw new Error("card");
    return res.blob();
  };

  const download = async () => {
    setBusy("download");
    try {
      const url = URL.createObjectURL(await fetchCard());
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      flash("Could not download the card");
    } finally {
      setBusy(null);
    }
  };

  const share = async () => {
    const link = `${window.location.origin}/lookup?address=${address}`;
    const text = "My RicoMatrix royalty card 👑 Own. Resell. Earn.";
    setBusy("share");
    try {
      const file = new File([await fetchCard()], fileName, { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], text, url: link });
      } else if (navigator.share) {
        await navigator.share({ text, url: link });
      } else {
        await navigator.clipboard?.writeText(link);
        flash("Link copied");
      }
    } catch (error) {
      if ((error as Error)?.name !== "AbortError") {
        await navigator.clipboard?.writeText(link).catch(() => undefined);
        flash("Link copied");
      }
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="w-full max-w-[360px] [perspective:1200px]">
        <div
          ref={ref}
          onPointerMove={onMove}
          onPointerLeave={() => setTilt({ x: 0, y: 0, px: 50, py: 50, active: false })}
          className="relative aspect-[5/7] w-full rounded-[22px] shadow-[0_25px_60px_-15px_rgba(250,204,21,0.35)] transition-transform duration-200 ease-out will-change-transform"
          style={{ transform: `rotateX(${tilt.x}deg) rotateY(${tilt.y}deg) scale(${tilt.active ? 1.02 : 1})` }}
        >
          {!loaded && !failed && (
            <div className="absolute inset-0 animate-pulse rounded-[22px] border border-yellow-500/30 bg-gradient-to-b from-yellow-500/10 via-slate-900 to-black" />
          )}
          {failed ? (
            <div className="absolute inset-0 flex items-center justify-center rounded-[22px] border border-slate-700 bg-slate-900/60 p-6 text-center text-sm text-slate-400">
              The card could not load right now.
            </div>
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={src}
              alt={`RicoMatrix royalty card for license #${licenseId}`}
              onLoad={() => setLoaded(true)}
              onError={() => setFailed(true)}
              className={`h-full w-full rounded-[22px] transition-opacity duration-500 ${loaded ? "opacity-100" : "opacity-0"}`}
              draggable={false}
            />
          )}
          {/* Holographic foil glare that follows the pointer */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-[22px] mix-blend-color-dodge transition-opacity duration-300"
            style={{
              opacity: tilt.active ? 0.55 : 0,
              background: `radial-gradient(circle at ${tilt.px}% ${tilt.py}%, rgba(255,255,255,0.55), rgba(255,255,255,0) 45%), linear-gradient(${105 + tilt.y * 3}deg, rgba(255,0,170,0.18), rgba(0,255,255,0.18), rgba(255,255,0,0.18))`,
            }}
          />
        </div>
      </div>

      <div className="flex w-full max-w-[360px] gap-2">
        <button
          type="button"
          onClick={download}
          disabled={busy !== null || failed}
          className="flex-1 rounded-xl bg-gradient-to-r from-yellow-300 via-amber-400 to-yellow-500 px-4 py-2.5 text-sm font-semibold text-black transition hover:brightness-110 disabled:opacity-50"
        >
          {busy === "download" ? "Preparing…" : "Download card"}
        </button>
        <button
          type="button"
          onClick={share}
          disabled={busy !== null || failed}
          className="flex-1 rounded-xl border border-yellow-500/40 bg-slate-900 px-4 py-2.5 text-sm font-semibold text-yellow-100 transition hover:border-yellow-400 disabled:opacity-50"
        >
          {busy === "share" ? "Opening…" : "Share"}
        </button>
      </div>
      <p className="h-4 text-xs text-slate-400">{note}</p>
    </div>
  );
}
