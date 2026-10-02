"use client";

import { Header as SharedHeader, type HeaderNavItem } from "@rico-matrix/ui";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { LanguageSwitcher } from "../Common/LanguageSwitcher";

const MAIN_APP_URL =
  process.env.NEXT_PUBLIC_MAIN_APP_URL || "https://matrix.ricomatrix.com";
const STAKING_APP_URL =
  process.env.NEXT_PUBLIC_STAKING_APP_URL || "https://stake.ricomatrix.com";

// Token is standalone — its own single page, plus outbound links to the
// apps that actually handle earning (main) and locking (staking) RICO.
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
      name: t("navigation.rico"),
      href: STAKING_APP_URL,
      current: false,
      icon: "◎",
      external: true,
    },
    {
      name: t("navigation.matrix"),
      href: MAIN_APP_URL,
      current: false,
      icon: "◆",
      external: true,
    },
  ];

  return (
    <SharedHeader
      navigation={navigation}
      languageSwitcher={<LanguageSwitcher />}
    />
  );
};
