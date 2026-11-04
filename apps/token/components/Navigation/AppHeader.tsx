"use client";

import { Header as SharedHeader, type HeaderNavItem } from "@rico-matrix/ui";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { LanguageSwitcher } from "../Common/LanguageSwitcher";
import { TELEGRAM_URL } from "@/lib/links";

// Token is a single page: its nav jumps between sections, with Staking
// flagged "Soon" until the new staking launches.
const svg = (path: React.ReactNode) => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {path}
  </svg>
);

export const Header = () => {
  const pathname = usePathname();
  const t = useTranslations("Header");

  const navigation: HeaderNavItem[] = [
    {
      name: t("navigation.token"),
      href: "/",
      current: pathname === "/",
      icon: "⬡",
      iconSvg: svg(<><path d="M12 2.5 20.5 7.3v9.4L12 21.5l-8.5-4.8V7.3L12 2.5Z" /><path d="M9 12h6M12 9v6" /></>),
    },
    {
      name: t("navigation.tokenomics"),
      href: "/#tokenomics",
      current: false,
      icon: "◔",
      iconSvg: svg(<><path d="M12 3a9 9 0 1 0 9 9h-9V3Z" /><path d="M15 3.5A9 9 0 0 1 20.5 9H15V3.5Z" /></>),
    },
    {
      name: t("navigation.rico"),
      href: "/#staking",
      current: false,
      icon: "◎",
      iconSvg: svg(<><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="4" /><path d="M12 3.5v4.5M12 16v4.5" /></>),
      badge: t("navigation.soon"),
    },
    {
      name: t("navigation.roadmap"),
      href: "/#roadmap",
      current: false,
      icon: "➤",
      iconSvg: svg(<><path d="M4 20 9 4M20 20 15 4" /><path d="M12 6v2M12 11v2M12 16v2" /></>),
    },
  ];

  return (
    <SharedHeader
      navigation={navigation}
      languageSwitcher={<LanguageSwitcher />}
      logoSrc="/rico-token.png"
      brandName="RICO Token"
      tagline="Powers automated trading"
      socialLinks={[{ name: "Telegram", href: TELEGRAM_URL }]}
      showConnectWallet={false}
    />
  );
};
