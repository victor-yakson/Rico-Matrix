import type { Metadata } from "next";
import LookupClient from "./LookupClient";
import { parseLicenseId } from "../../lib/lookup";

type Props = { searchParams: Promise<{ id?: string }> };

// Shared lookup links preview as the account's royalty card on Telegram, X, WhatsApp, etc.
export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const { id: rawId } = await searchParams;
  const id = parseLicenseId(rawId);
  if (id === null) {
    return { title: "Account Lookup", description: "Look up any RicoMatrix account: packages, earnings, royalty and referrals." };
  }
  const image = { url: `/api/lookup/card?id=${id}`, width: 750, height: 1050, alt: `RicoMatrix royalty card for license #${id}` };
  const title = `Royalty Holder #${id}`;
  const description = "Packages, earnings, royalty and team, live from BNB Smart Chain.";
  return {
    title,
    description,
    openGraph: { title, description, images: [image] },
    twitter: { card: "summary_large_image", title, description, images: [image.url] },
  };
}

export default function LookupPage() {
  return <LookupClient />;
}
