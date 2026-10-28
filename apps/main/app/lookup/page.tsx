import type { Metadata } from "next";
import { isAddress, getAddress } from "viem";
import LookupClient from "./LookupClient";

type Props = { searchParams: Promise<{ address?: string }> };

// Shared lookup links preview as the account's royalty card on Telegram, X, WhatsApp, etc.
export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const { address } = await searchParams;
  if (!address || !isAddress(address)) {
    return { title: "Account Lookup", description: "Look up any RicoMatrix account: packages, earnings, royalty and referrals." };
  }
  const a = getAddress(address);
  const short = `${a.slice(0, 6)}…${a.slice(-4)}`;
  const image = { url: `/api/lookup/card?address=${a}`, width: 750, height: 1050, alt: `RicoMatrix royalty card for ${short}` };
  const title = `Royalty Holder ${short}`;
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
