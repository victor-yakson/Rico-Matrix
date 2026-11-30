import type { Metadata } from "next";
import ProspectClient from "./ProspectClient";

export const metadata: Metadata = {
  title: "Submit a prospect · RicoMatrix",
  description: "Members: send a warm prospect to the RicoMatrix closing team and keep the referral credit.",
  robots: { index: false },
};

export default function ProspectPage() {
  return <ProspectClient />;
}
