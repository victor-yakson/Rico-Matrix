// The "Grand Master of Rico Matrix" title. Alhaji Ukasha was crowned while he was the #1 top
// referrer; the title follows the #1 referrer, so once another wallet overtakes him he is shown as
// the former Grand Master (his avatar and flag stay next to his address).
export const GRAND_MASTER = {
  name: "Alhaji Ukasha",
  flag: "🇳🇬",
  countryKey: "nigeria",
  address: (
    process.env.NEXT_PUBLIC_GRAND_MASTER_ADDRESS ||
    "0x8ab0938509e28f1c9e1ca9ca3de1982e54f169bf"
  ).toLowerCase(),
  avatar: "/grand-master/alhaji-ukasha.webp",
} as const;

export const isGrandMasterAddress = (address?: string | null) =>
  !!address && address.toLowerCase() === GRAND_MASTER.address;

/** The title belongs to whoever tops the referrer board. */
export const grandMasterState = (rankedAddresses: string[]) => {
  const first = rankedAddresses.find((a) => a && !/^0x0{40}$/i.test(a));
  const heldByUkasha = isGrandMasterAddress(first);
  const inList = rankedAddresses.some((a) => isGrandMasterAddress(a));
  return {
    current: first ?? null,
    heldByUkasha,
    // Shown as "former" whenever someone else holds the #1 spot.
    formerOffBoard: !!first && !heldByUkasha && !inList,
  };
};
