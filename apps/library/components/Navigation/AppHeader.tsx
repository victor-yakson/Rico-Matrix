"use client";

import { Header as SharedHeader, type HeaderNavItem } from "@rico-matrix/ui";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { LanguageSwitcher } from "../Common/LanguageSwitcher";

// The library is a standalone app — its nav covers its own routes only
// (no other apps to point to). Admin is intentionally left out: it's
// self-gated to the contract owner and not a destination for regular users.
export const Header = () => {
  const pathname = usePathname();
  const t = useTranslations("Header");

  const navigation: HeaderNavItem[] = [
    {
      name: t("navigation.marketplace"),
      href: "/",
      current: pathname === "/",
      icon: "◫",
    },
    {
      name: t("navigation.launchBook"),
      href: "/upload",
      current: pathname === "/upload",
      icon: "✎",
    },
    {
      name: t("navigation.myLibrary"),
      href: "/my-books",
      current: pathname === "/my-books",
      icon: "▤",
    },
    {
      name: t("navigation.authorDashboard"),
      href: "/author",
      current: pathname === "/author",
      icon: "◉",
    },
  ];

  return (
    <SharedHeader
      navigation={navigation}
      languageSwitcher={<LanguageSwitcher />}
    />
  );
};
