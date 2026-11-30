"use client";

import Link from "next/link";
import { toast } from "sonner";
import { useAccount } from "wagmi";

// Tracked invitation links, one per channel, and the way into the prospect portal. Every link goes to /join with the
// member's wallet as the referral code and the channel as the source, so management can see which platform brings in
// the most (and the best) leads.

const CHANNELS = [
  { key: "whatsapp", label: "WhatsApp", icon: "💬" },
  { key: "telegram", label: "Telegram", icon: "✈️" },
  { key: "facebook", label: "Facebook", icon: "📘" },
  { key: "seminar", label: "Seminar", icon: "🎤" },
  { key: "door2door", label: "Door to door", icon: "🚪" },
] as const;

const MESSAGE = "Join me on RicoMatrix. Create your profile in a minute and get started:";

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export function ReferralTools({ tone = "dark" }: { tone?: "dark" | "gold" }) {
  const { address } = useAccount();
  if (!address) return null;

  const linkFor = (src: string) => `${window.location.origin}/join?ref=${address}&src=${src}`;

  const share = async (src: (typeof CHANNELS)[number]["key"]) => {
    const link = linkFor(src);
    if (src === "whatsapp") return void window.open(`https://wa.me/?text=${encodeURIComponent(`${MESSAGE} ${link}`)}`, "_blank", "noopener,noreferrer");
    if (src === "telegram") return void window.open(`https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(MESSAGE)}`, "_blank", "noopener,noreferrer");
    if (src === "facebook") return void window.open(`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(link)}`, "_blank", "noopener,noreferrer");
    const ok = await copyText(link);
    toast[ok ? "success" : "error"](ok ? "Link copied" : "Could not copy the link");
  };

  const chip =
    tone === "gold"
      ? "border-white/10 bg-white/[0.05] text-[#f1d285] hover:bg-white/[0.1]"
      : "border-slate-700 bg-slate-800/60 text-slate-200 hover:border-amber-300/60";

  return (
    <div className="space-y-3">
      <div>
        <p className={`mb-2 text-xs font-semibold uppercase tracking-[0.14em] ${tone === "gold" ? "text-[#b9ab8c]" : "text-slate-400"}`}>Tracked links</p>
        <div className="flex flex-wrap gap-2">
          {CHANNELS.map((c) => (
            <button key={c.key} type="button" onClick={() => void share(c.key)} className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${chip}`}>
              <span aria-hidden="true">{c.icon}</span>
              {c.label}
            </button>
          ))}
        </div>
      </div>

      <Link
        href="/prospect"
        className="flex items-center justify-between gap-3 rounded-xl border border-amber-300/40 bg-amber-300/10 px-4 py-3 text-sm font-semibold text-amber-100 transition hover:bg-amber-300/20"
      >
        <span>
          Submit a prospect for closing
          <span className="mt-0.5 block text-xs font-normal text-amber-100/70">Our team calls them. You keep the credit.</span>
        </span>
        <span aria-hidden="true">→</span>
      </Link>
    </div>
  );
}
