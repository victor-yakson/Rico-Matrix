/** ISO 3166-1 alpha-2 code -> flag emoji (regional indicators). Empty for unknown/invalid codes. */
export const flagEmoji = (code?: string | null): string => {
  const c = (code || "").trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(c) || c === "XX" || c === "T1") return "";
  return String.fromCodePoint(...[...c].map((ch) => 0x1f1a5 + ch.charCodeAt(0)));
};
