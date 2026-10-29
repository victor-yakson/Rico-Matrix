import type { Metadata } from "next";
import ProofClient from "./ProofClient";
import { parseLicenseId } from "../../lib/lookup";

type Props = { searchParams: Promise<{ id?: string }> };

// Shared proof links preview as the account's royalty card on Telegram, X, WhatsApp, etc.
export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const { id: rawId } = await searchParams;
  const id = parseLicenseId(rawId);
  if (id === null) {
    return { title: "Proof", description: "Ask about any RicoMatrix license: packages, earnings, royalty and referrals, read live from BNB Smart Chain." };
  }
  const image = { url: `/api/proof/card?id=${id}`, width: 750, height: 1050, alt: `RicoMatrix royalty card for license #${id}` };
  const title = `Royalty Holder #${id}`;
  const description = "Packages, earnings, royalty and team, live from BNB Smart Chain.";
  return {
    title,
    description,
    openGraph: { title, description, images: [image] },
    twitter: { card: "summary_large_image", title, description, images: [image.url] },
  };
}

export default function ProofPage() {
  return <ProofClient />;
}
