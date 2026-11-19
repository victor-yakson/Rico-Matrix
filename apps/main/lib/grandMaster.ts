// Title holders on the leaderboards. Each title follows the #1 wallet of its board: when another
// wallet overtakes the holder, the holder is shown as "former" (avatar and flag stay next to the
// address) and the crown moves to the new #1.
//
//  - Grand Master (Top Referrers): Alhaji Ukasha
//  - Queen of Rico Matrix (Top Earners): Barawi Blessing Adanna; Joseph Adigizi is the former King
export type Person = {
  name: string;
  flag: string;
  countryKey: string | null;
  /** Lower-case wallet, or null when it isn't known (then they only appear in the spotlight). */
  address: string | null;
  avatar: string;
};

export type BoardKey = "referrers" | "earners";

export type BoardTitle = {
  board: BoardKey;
  /** Keys under the "GrandMaster" messages namespace. */
  titleKey: string;
  shortKey: string;
  formerKey: string;
  holder: Person;
  /** Earlier holders of the same title, always shown as former. */
  earlier: { person: Person; formerKey: string; /** Short label for table rows. */ tagKey: string }[];
};

const addr = (env: string | undefined, fallback: string | null) =>
  (env || fallback)?.toLowerCase() ?? null;

export const GRAND_MASTER: BoardTitle = {
  board: "referrers",
  titleKey: "title",
  shortKey: "title",
  formerKey: "former",
  holder: {
    name: "Alhaji Ukasha",
    flag: "🇳🇬",
    countryKey: "nigeria",
    address: addr(process.env.NEXT_PUBLIC_GRAND_MASTER_ADDRESS, "0x8ab0938509e28f1c9e1ca9ca3de1982e54f169bf"),
    avatar: "/grand-master/alhaji-ukasha.webp",
  },
  earlier: [],
};

export const QUEEN: BoardTitle = {
  board: "earners",
  titleKey: "queen",
  shortKey: "queenShort",
  formerKey: "formerQueen",
  holder: {
    name: "Barawi Blessing Adanna",
    flag: "",
    countryKey: null,
    address: addr(process.env.NEXT_PUBLIC_QUEEN_ADDRESS, "0x026b8b96b81caf8fc5baa69dde155f4db7875c93"),
    avatar: "/grand-master/blessing-barawi.webp",
  },
  earlier: [
    {
      formerKey: "formerKing",
      tagKey: "formerKingShort",
      person: {
        name: "Joseph Adigizi",
        flag: "",
        countryKey: null,
        // The #1 earner until Blessing's wallet overtook it (on-chain history); override with env.
        address: addr(process.env.NEXT_PUBLIC_FORMER_KING_ADDRESS, "0x7740837b870e463c9da8b7aeda9476addbb70275"),
        avatar: "/grand-master/joseph-adigizi.webp",
      },
    },
  ],
};

export const titleForBoard = (board: BoardKey): BoardTitle =>
  board === "referrers" ? GRAND_MASTER : QUEEN;

const same = (a: string | null, b?: string | null) => !!a && !!b && a === b.toLowerCase();

/** Who (if anyone) from the title's history owns this wallet, and in what role. */
export const personAt = (title: BoardTitle, address?: string | null) => {
  if (same(title.holder.address, address)) return { person: title.holder, formerKey: title.formerKey, tagKey: title.formerKey, isHolder: true };
  const e = title.earlier.find((x) => same(x.person.address, address));
  return e ? { person: e.person, formerKey: e.formerKey, tagKey: e.tagKey, isHolder: false } : null;
};

/** The title belongs to whoever tops the board. */
export const titleState = (title: BoardTitle, rankedAddresses: string[]) => {
  const first = rankedAddresses.find((a) => a && !/^0x0{40}$/i.test(a));
  const held = same(title.holder.address, first);
  const inList = rankedAddresses.some((a) => same(title.holder.address, a));
  return {
    current: first ?? null,
    held,
    // Holder was overtaken and fell out of the visible list.
    formerOffBoard: !!first && !held && !inList,
  };
};
