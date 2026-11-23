import type { Metadata } from "next";
import FestivalClient from "./FestivalClient";

const title = "Festival Promo · RicoMatrix";
const description =
  "Refer people who reach Package 5 and win 100 RICO, 5 L of vegetable oil, 25 kg of rice with a T-shirt, or an iPhone 18 Pro Max. Live progress, batches and claims, tracked on BNB Smart Chain.";

export const metadata: Metadata = {
  title,
  description,
  openGraph: { title, description, images: [{ url: "/logo.png" }] },
  twitter: { card: "summary", title, description, images: ["/logo.png"] },
};

export default function FestivalPage() {
  return <FestivalClient />;
}
