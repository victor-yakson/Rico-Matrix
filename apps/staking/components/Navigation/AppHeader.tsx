"use client";

import { Header as SharedHeader, type HeaderNavItem } from "@rico-matrix/ui";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { LanguageSwitcher } from "../Common/LanguageSwitcher";

// Staking is standalone — its nav covers its own two routes only.
export const Header = () => {
  const pathname = usePathname();
  const t = useTranslations("Header");

  const navigation: HeaderNavItem[] = [
    {
      name: t("navigation.rico"),
      href: "/",
      current: pathname === "/",
      icon: "◎",
    },
    {
      name: t("navigation.token"),
      href: "/token",
      current: pathname === "/token",
      icon: "⬡",
    },
  ];

  return (
    <SharedHeader
      navigation={navigation}
      languageSwitcher={<LanguageSwitcher />}
    />
  );
};
