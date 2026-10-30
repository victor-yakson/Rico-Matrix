"use client";

import { Header as SharedHeader, type HeaderNavItem } from "@rico-matrix/ui";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { LanguageSwitcher } from "../Common/LanguageSwitcher";
import { TELEGRAM_URL } from "@/lib/links";

// Token is a single page: its nav jumps between sections, with Staking
// flagged "Soon" until the new staking launches.
export const Header = () => {
  const pathname = usePathname();
  const t = useTranslations("Header");

  const navigation: HeaderNavItem[] = [
    {
      name: t("navigation.token"),
      href: "/",
      current: pathname === "/",
      icon: "⬡",
    },
    {
      name: t("navigation.tokenomics"),
      href: "/#tokenomics",
      current: false,
      icon: "◔",
    },
    {
      name: t("navigation.rico"),
      href: "/#staking",
      current: false,
      icon: "◎",
      badge: t("navigation.soon"),
    },
    {
      name: t("navigation.roadmap"),
      href: "/#roadmap",
      current: false,
      icon: "➤",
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
