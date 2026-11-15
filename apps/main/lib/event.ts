// The Abuja gala, held on 4 December 2026 and open to people living in Abuja (the FCT) only.
// Set NEXT_PUBLIC_EVENT_VENUE once the venue is confirmed, and NEXT_PUBLIC_EVENT_DATE to add a start time
// (ISO 8601 with offset, e.g. 2026-12-04T16:00:00+01:00); a plain date such as 2026-12-04 shows the day only.
export const EVENT = {
  name: "RicoMatrix Success Gala",
  city: "Abuja, Nigeria",
  dateIso: process.env.NEXT_PUBLIC_EVENT_DATE || "2026-12-04",
  venue: process.env.NEXT_PUBLIC_EVENT_VENUE || "",
  // The headline prizes, then the smaller ones. Add or reorder here and the page follows.
  grandPrizes: [
    { icon: "📱", title: "iPhone 18", text: "The newest iPhone, given away on the night." },
    { icon: "✈️", title: "Vacation abroad", text: "A trip overseas for one lucky guest." },
    { icon: "☀️", title: "Solar generator", text: "Clean power for your home, no fuel needed." },
  ],
  morePrizes: [
    { icon: "❄️", title: "Air conditioners" },
    { icon: "🍚", title: "Bags of rice" },
    { icon: "🛢️", title: "Cooking oil" },
    { icon: "🎁", title: "More surprises" },
  ],
} as const;

// The moment the countdown runs to. A plain date means the start of the day in Nigeria (UTC+1).
export function eventStartMs(): number {
  const iso = EVENT.dateIso;
  const t = Date.parse(iso.includes("T") ? iso : `${iso}T00:00:00+01:00`);
  return Number.isNaN(t) ? 0 : t;
}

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
