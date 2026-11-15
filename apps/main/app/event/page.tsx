import type { Metadata } from "next";
import EventClient from "./EventClient";
import { EVENT, eventStartMs } from "../../lib/event";

const title = "RicoMatrix Success Gala · Abuja";
const description =
  "We are celebrating our users in Abuja on 4 December and you are invited. Free for Abuja residents, with an iPhone 18, a vacation abroad, a solar generator, air conditioners, rice, cooking oil and more to be won. Reserve your seat.";

export const metadata: Metadata = {
  title,
  description,
  openGraph: { title, description, images: [{ url: "/logo.png" }] },
  twitter: { card: "summary", title, description, images: ["/logo.png"] },
};

// Formatted on the server in one fixed time zone so every visitor reads the same date and time.
function describeDate(iso: string) {
  const t = Date.parse(iso);
  if (!iso || Number.isNaN(t)) return null;
  const d = new Date(t);
  // A plain date (no "T") means the start time is not set yet, so only the day is shown.
  return {
    date: new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Lagos", weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(d),
    time: !iso.includes("T") ? null : new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Lagos", hour: "numeric", minute: "2-digit", hour12: true }).format(d),
  };
}

export default function EventPage() {
  return <EventClient when={describeDate(EVENT.dateIso)} venue={EVENT.venue || null} startsAt={eventStartMs()} />;
}
