"use client";

import { Header as SharedHeader, type HeaderNavItem } from "@rico-matrix/ui";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { LanguageSwitcher } from "../Common/LanguageSwitcher";

// Builds this app's nav config and passes it into the shared Header —
// keeps the shared component free of any app-specific routing/i18n.
export const Header = () => {
  const pathname = usePathname();
  const t = useTranslations("Header");

  const navigation: HeaderNavItem[] = [
    {
      name: t("navigation.dashboard"),
      href: "/",
      current: pathname === "/",
      icon: "⌂",
    },
    {
      name: t("navigation.chapters"),
      href: "/chapters",
      current: pathname === "/chapters",
      icon: "▤",
    },
    {
      name: t("navigation.skills"),
      href: "/skills",
      current: pathname === "/skills",
      icon: "◈",
    },
    {
      name: t("navigation.matrix"),
      href: "/matrix",
      current: pathname === "/matrix",
      icon: "◉",
    },
    {
      name: t("navigation.royalty"),
      href: "/royalty",
      current: pathname === "/royalty",
      icon: "◌",
    },
    {
      name: t("navigation.rewards"),
      href: "/rewards",
      current: pathname === "/rewards",
      icon: "🎁",
    },
    {
      name: t("navigation.migrate"),
      href: "/migrate",
      current: pathname === "/migrate",
      icon: "⇄",
    },
    {
      name: t("navigation.documentation"),
      href: "/documentation",
      current: pathname === "/documentation",
      icon: "≣",
    },
  ];

  return (
    <SharedHeader
      navigation={navigation}
      languageSwitcher={<LanguageSwitcher />}
    />
  );
};
