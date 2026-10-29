import type { Metadata } from "next";
import "./globals.css";
import { Web3Provider } from "@rico-matrix/web3";
import { PageTransition } from "@/components/Layout/PageTransition";
import { Toaster } from "sonner";
import { getLocale, getMessages } from "next-intl/server";
import { NextIntlClientProvider } from "next-intl";
import WalletCookieSync from "@/components/Common/WalletCookieSync";

const SITE_URL = "https://ricotoken.org";
const SITE_DESCRIPTION =
  "$RICO is the fixed-supply, deflationary utility token that powers automated trading on BNB Smart Chain: 100M hard cap, no minting, 25% of platform gas burned. Staking coming soon.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "$RICO Token | The Token That Powers Automated Trading",
    template: "%s | RICO Token",
  },
  description: SITE_DESCRIPTION,
  openGraph: {
    type: "website",
    siteName: "RICO Token",
    title: "$RICO Token | The Token That Powers Automated Trading",
    description: SITE_DESCRIPTION,
    url: SITE_URL,
    images: [{ url: "/og.png", width: 1200, height: 630 }],
  },
  twitter: {
    card: "summary_large_image",
    title: "$RICO Token | The Token That Powers Automated Trading",
    description: SITE_DESCRIPTION,
    images: ["/og.png"],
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
          <Web3Provider appName="RicoMatrix Token">
            <Toaster
              position="top-center"
              expand={true}
              richColors
              closeButton
            />
            <WalletCookieSync />
            <PageTransition>{children}</PageTransition>
          </Web3Provider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
