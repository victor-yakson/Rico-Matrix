"use client";

import { toast } from "sonner";
import { useAccount } from "wagmi";
import { useConnectModal } from "@rainbow-me/rainbowkit";

const SHARE_TEXT = (link: string) =>
  `Join me on RicoMatrix this Christmas! 🎄 Sign up with my link and we both get a shot at RICO, food hampers and an iPhone 18 Pro Max: ${link}`;

async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(area);
    return ok;
  }
}

/**
 * The call to action: hands the visitor their referral link. A connected wallet gets "copy my link" and a WhatsApp
 * share; anyone else goes straight to the wallet connect modal. `onCelebrate` pops confetti on a copy.
 */
export function FestivalCta({ onCelebrate, small = false, primaryOnly = false }: { onCelebrate?: () => void; small?: boolean; primaryOnly?: boolean }) {
  const { address } = useAccount();
  const { openConnectModal } = useConnectModal();

  const link = () => `${window.location.origin}?ref=${address}`;

  const copyLink = async () => {
    if (!address) return openConnectModal?.();
    if (await copy(link())) {
      toast.success("Link copied", { description: "Every friend who joins and reaches Package 5 counts." });
      onCelebrate?.();
    } else {
      toast.error("Could not copy. Use the link on your dashboard.");
    }
  };

  const share = () => {
    if (!address) return openConnectModal?.();
    window.open(`https://wa.me/?text=${encodeURIComponent(SHARE_TEXT(link()))}`, "_blank", "noopener,noreferrer");
    onCelebrate?.();
  };

  const size = small ? "fx-btn-sm" : "";
  return (
    <div className="flex flex-wrap items-center gap-2.5">
      <button type="button" onClick={() => void copyLink()} className={`fx-btn fx-btn-primary ${size} ${primaryOnly ? "w-full" : ""}`}>
        {address ? "Copy my link" : "Get my link"} <span aria-hidden="true">→</span>
      </button>
      {!primaryOnly && (
        <button type="button" onClick={share} className={`fx-btn fx-btn-glass ${size}`}>
          <span aria-hidden="true">💬</span> Share
        </button>
      )}
    </div>
  );
}
