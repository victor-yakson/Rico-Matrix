import type { Metadata } from "next";
import JoinClient from "./JoinClient";

const title = "Join RicoMatrix";
const description = "Create your RicoMatrix profile in a minute, then connect your wallet. No username or password.";

export const metadata: Metadata = {
  title,
  description,
  openGraph: { title, description, images: [{ url: "/logo.png" }] },
  twitter: { card: "summary", title, description, images: ["/logo.png"] },
};

// The tracked invitation link: ricomatrix.com/join?ref=<license or wallet>&src=<channel>
export default function JoinPage() {
  return <JoinClient />;
}
