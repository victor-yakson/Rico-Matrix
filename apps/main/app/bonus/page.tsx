import fs from "node:fs";
import path from "node:path";
import type { Metadata } from "next";
import FestivalClient from "./FestivalClient";
import { REWARDS, type FestivalMedia } from "../../lib/festival";

const title = "Festival Promo · RicoMatrix";
const description =
  "This Christmas, refer people who reach Package 5 and win 100 RICO, 5 L of vegetable oil, 25 kg of rice with a T-shirt, or an iPhone 18 Pro Max. Live progress, batches and claims, tracked on BNB Smart Chain.";

export const metadata: Metadata = {
  title,
  description,
  openGraph: { title, description, images: [{ url: "/logo.png" }] },
  twitter: { card: "summary", title, description, images: ["/logo.png"] },
};

// Real photos and videos are optional: drop files named after the prize into public/festival (see FestivalMedia).
function detectMedia(): FestivalMedia {
  let files: string[] = [];
  try {
    files = fs.readdirSync(path.join(process.cwd(), "public", "festival"));
  } catch {
    return {};
  }
  const find = (base: string, exts: string[]) => {
    const hit = files.find((f) => exts.some((e) => f.toLowerCase() === `${base}.${e}`));
    return hit ? `/festival/${hit}` : undefined;
  };
  const media: FestivalMedia = {};
  for (const r of REWARDS) {
    const photo = find(r.key, ["jpg", "jpeg", "png", "webp", "avif"]);
    const video = find(r.key, ["mp4", "webm"]);
    if (photo || video) media[r.key] = { photo, video };
  }
  const reel = find("reel", ["mp4", "webm"]);
  if (reel) media.reel = reel;
  return media;
}

export default function FestivalPage() {
  return <FestivalClient media={detectMedia()} />;
}
