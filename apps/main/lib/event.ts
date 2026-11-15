// The Abuja gala, held on 4 December 2026 and open to people living in Abuja (the FCT) only.
// Set NEXT_PUBLIC_EVENT_VENUE once the venue is confirmed, and NEXT_PUBLIC_EVENT_DATE to add a start time
// (ISO 8601 with offset, e.g. 2026-12-04T16:00:00+01:00); a plain date such as 2026-12-04 shows the day only.
export const EVENT = {
  name: "RicoMatrix Success Gala",
  city: "Abuja, Nigeria",
  dateIso: process.env.NEXT_PUBLIC_EVENT_DATE || "2026-12-04",
  venue: process.env.NEXT_PUBLIC_EVENT_VENUE || "",
  giveaways: [
    { icon: "🍚", title: "Rice", text: "Bags of rice for guests to take home" },
    { icon: "❄️", title: "Air conditioners", text: "ACs given away on the night" },
    { icon: "🛢️", title: "Cooking oil", text: "Cooking oil for the household" },
  ],
} as const;

export const EVENT_STATE = "FCT (Abuja)";

// The six area councils of the FCT: the only places the gala takes guests from.
export const AREA_COUNCILS = ["Abaji", "Abuja Municipal (AMAC)", "Bwari", "Gwagwalada", "Kuje", "Kwali"] as const;

// Accepts 0803…, +234803… and 234803…; returns the local 11-digit form, or null when it is not a Nigerian mobile.
export function normalizeNgPhone(input: string): string | null {
  const digits = input.replace(/[\s\-().]/g, "");
  let local = digits;
  if (/^\+234\d{10}$/.test(digits)) local = `0${digits.slice(4)}`;
  else if (/^234\d{10}$/.test(digits)) local = `0${digits.slice(3)}`;
  return /^0[789][01]\d{8}$/.test(local) ? local : null;
}
