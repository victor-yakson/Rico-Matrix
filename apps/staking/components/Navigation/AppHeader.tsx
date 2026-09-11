"use client";

import { Header as SharedHeader, type HeaderNavItem } from "@rico-matrix/ui";
import { TOKEN_APP_URL } from "@rico-matrix/contracts";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { LanguageSwitcher } from "../Common/LanguageSwitcher";

// Staking is standalone — its nav covers its own routes only. /migrate is
// here because both migrators are configured in this app. Token info now
// lives in its own app (apps/token), so that entry links out.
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
      href: TOKEN_APP_URL,
      current: false,
      icon: "⬡",
      external: true,
    },
    {
      name: t("navigation.migrate"),
      href: "/migrate",
      current: pathname === "/migrate",
      icon: "⇄",
    },
  ];

  return (
    <SharedHeader
      navigation={navigation}
      languageSwitcher={<LanguageSwitcher />}
    />
  );
};
