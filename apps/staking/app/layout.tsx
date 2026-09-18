import type { Metadata } from "next";
import "./globals.css";
import { Web3Provider } from "@rico-matrix/web3";
import { PageTransition } from "@/components/Layout/PageTransition";
import { Toaster } from "sonner";
import { getLocale, getMessages } from "next-intl/server";
import { NextIntlClientProvider } from "next-intl";
import WalletCookieSync from "@/components/Common/WalletCookieSync";
import NetworkShowcase from "@/components/Common/NetworkShowcase";
import { MigrationNotice } from "@/components/Migration/MigrationNotice";

const SITE_URL = "https://stake.ricomatrix.com";
const SITE_DESCRIPTION =
  "Stake $RICO on RicoMatrix: fixed-term staking plans, bonus tiers, and reward tracking for the RicoMatrix Learn-to-Earn ecosystem.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "RICO Staking | RicoMatrix",
    template: "%s | RicoMatrix Staking",
  },
  description: SITE_DESCRIPTION,
  openGraph: {
    type: "website",
    siteName: "RicoMatrix Staking",
    title: "RICO Staking | RicoMatrix",
    description: SITE_DESCRIPTION,
    url: SITE_URL,
    images: [{ url: "/logo.png" }],
  },
  twitter: {
    card: "summary",
    title: "RICO Staking | RicoMatrix",
    description: SITE_DESCRIPTION,
    images: ["/logo.png"],
  },
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const locale = await getLocale();
  const messages = await getMessages();

  return (
    <html lang={locale} style={{ backgroundColor: "#070707" }}>
      <body
        className="theme-app min-h-screen text-slate-50 relative"
        style={{ backgroundColor: "#070707" }}
      >
        <div className="theme-background" />
        <NextIntlClientProvider locale={locale} messages={messages}>
          <Web3Provider appName="RicoMatrix Staking">
            <Toaster
              position="top-center"
              expand={true}
              richColors
              closeButton
            />
            <WalletCookieSync />
            <NetworkShowcase />
            {/* App-wide: the migration deadline is hard, so the notice must
                reach users landing on any route, not just the dashboard. */}
            <MigrationNotice />
            <PageTransition>{children}</PageTransition>
          </Web3Provider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
