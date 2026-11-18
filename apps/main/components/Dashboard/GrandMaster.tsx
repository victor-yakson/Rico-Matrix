import Image from "next/image";
import { useTranslations } from "next-intl";
import { isHolderAddress, type TitleHolder } from "@/lib/grandMaster";

const Crown = ({ className = "" }: { className?: string }) => (
  <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
    <path d="m3 8 4.5 4L12 4.5 16.5 12 21 8l-1.8 10.5H4.8L3 8Zm2 12h14v1.6H5V20Z" />
  </svg>
);

/** Round photo avatar with a gold ring; `size` is in px. */
export const GrandMasterAvatar = ({
  holder,
  size = 36,
  crowned = false,
}: {
  holder: TitleHolder;
  size?: number;
  crowned?: boolean;
}) => (
  <span className="relative inline-flex shrink-0" style={{ width: size, height: size }}>
    <Image
      src={holder.avatar}
      alt={holder.name}
      width={size * 2}
      height={size * 2}
      className={`h-full w-full rounded-full object-cover ring-2 ${
        crowned ? "ring-[#f1d285] shadow-[0_0_18px_rgba(241,210,133,0.45)]" : "ring-slate-500/60"
      }`}
    />
    {crowned && (
      <Crown
        className="absolute -top-[0.55em] left-1/2 h-[0.9em] w-[1.1em] -translate-x-1/2 text-[#f1d285] drop-shadow-[0_2px_4px_rgba(0,0,0,0.6)]"
      />
    )}
  </span>
);

const holderLine = (holder: TitleHolder) => `${holder.flag ? `${holder.flag} ` : ""}${holder.name}`;

/** Small label under an address on a board. Null when there is nothing to say. */
export const GrandMasterTag = ({
  holder,
  address,
  rank,
}: {
  holder: TitleHolder;
  address: string;
  rank: number;
}) => {
  const t = useTranslations("GrandMaster");
  if (isHolderAddress(holder, address)) {
    return (
      <span className={`block truncate text-xs font-semibold ${rank === 0 ? "text-yellow-300" : "text-slate-400"}`}>
        {holderLine(holder)} · {rank === 0 ? t(holder.shortKey) : t(holder.formerKey)}
      </span>
    );
  }
  if (rank === 0) {
    return <span className="block text-xs font-semibold text-yellow-300">👑 {t(holder.shortKey)}</span>;
  }
  return null;
};

/** Spotlight card at the top of a board. */
export const GrandMasterSpotlight = ({
  holder,
  topAddress,
  formatAddress,
  showFormer,
}: {
  holder: TitleHolder;
  topAddress: string;
  formatAddress: (a: string) => string;
  /** The holder is no longer #1 and isn't in the visible list, so give them a line of their own. */
  showFormer: boolean;
}) => {
  const t = useTranslations("GrandMaster");
  const isHolder = isHolderAddress(holder, topAddress);
  const country = isHolder && holder.countryKey ? `${holder.flag} ${t(holder.countryKey)}` : null;
  return (
    <div className="mb-4 overflow-hidden rounded-xl border border-yellow-500/30 bg-[radial-gradient(120%_140%_at_0%_0%,rgba(241,210,133,0.16),rgba(15,17,24,0.6)_60%)] p-3.5">
      <div className="flex items-center gap-3.5">
        {isHolder ? (
          <span className="pt-2">
            <GrandMasterAvatar holder={holder} size={64} crowned />
          </span>
        ) : (
          <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full border border-yellow-500/40 bg-yellow-500/10 text-yellow-300">
            <Crown className="h-8 w-8" />
          </span>
        )}
        <div className="min-w-0">
          <p className="text-[0.65rem] font-semibold uppercase tracking-[0.22em] text-yellow-400/80">
            {t(holder.titleKey)}
          </p>
          <p className="truncate font-serif text-lg font-semibold text-slate-50">
            {isHolder ? holder.name : formatAddress(topAddress)}
          </p>
          {country && <p className="text-xs text-slate-400">{country}</p>}
        </div>
      </div>
      {showFormer && (
        <div className="mt-3 flex items-center gap-2.5 border-t border-white/8 pt-3 text-xs text-slate-400">
          <GrandMasterAvatar holder={holder} size={28} />
          <span>
            <span className="font-semibold text-slate-200">{holderLine(holder)}</span> · {t(holder.formerKey)}
          </span>
        </div>
      )}
    </div>
  );
};
