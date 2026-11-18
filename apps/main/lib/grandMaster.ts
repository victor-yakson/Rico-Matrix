// Title holders on the leaderboards. Each title follows the #1 wallet of its board: when another
// wallet overtakes the holder, the holder is shown as "former" (avatar and flag stay next to the
// address) and the crown moves to the new #1.
//
//  - Grand Master (Top Referrers): Alhaji Ukasha
//  - King of Rico Matrix (Top Earners): Joseph Adigizi
export type TitleHolder = {
  board: "referrers" | "earners";
  /** Keys under the "GrandMaster" messages namespace. */
  titleKey: "title" | "king";
  shortKey: "title" | "kingShort";
  formerKey: "former" | "formerKing";
  name: string;
  flag: string;
  countryKey: string | null;
  address: string;
  avatar: string;
};

export const GRAND_MASTER: TitleHolder = {
  board: "referrers",
  titleKey: "title",
  shortKey: "title",
  formerKey: "former",
  name: "Alhaji Ukasha",
  flag: "🇳🇬",
  countryKey: "nigeria",
  address: (
    process.env.NEXT_PUBLIC_GRAND_MASTER_ADDRESS ||
    "0x8ab0938509e28f1c9e1ca9ca3de1982e54f169bf"
  ).toLowerCase(),
  avatar: "/grand-master/alhaji-ukasha.webp",
};

export const KING: TitleHolder = {
  board: "earners",
  titleKey: "king",
  shortKey: "kingShort",
  formerKey: "formerKing",
  name: "Joseph Adigizi",
  flag: "",
  countryKey: null,
  address: (
    process.env.NEXT_PUBLIC_KING_ADDRESS ||
    "0x026b8b96b81caf8fc5baa69dde155f4db7875c93"
  ).toLowerCase(),
  avatar: "/grand-master/joseph-adigizi.webp",
};

export const holderForBoard = (board: "referrers" | "earners"): TitleHolder =>
  board === "referrers" ? GRAND_MASTER : KING;

export const isHolderAddress = (holder: TitleHolder, address?: string | null) =>
  !!address && address.toLowerCase() === holder.address;

/** The title belongs to whoever tops the board. */
export const titleState = (holder: TitleHolder, rankedAddresses: string[]) => {
  const first = rankedAddresses.find((a) => a && !/^0x0{40}$/i.test(a));
  const held = isHolderAddress(holder, first);
  const inList = rankedAddresses.some((a) => isHolderAddress(holder, a));
  return {
    current: first ?? null,
    held,
    // Holder was overtaken and fell out of the visible list.
    formerOffBoard: !!first && !held && !inList,
  };
};
