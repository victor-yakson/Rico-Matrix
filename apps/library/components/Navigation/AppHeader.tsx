"use client";

import { Header as SharedHeader, type HeaderNavItem } from "@rico-matrix/ui";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { LanguageSwitcher } from "../Common/LanguageSwitcher";

// The library is a standalone app — its nav covers its own routes only
// (no other apps to point to). Admin is intentionally left out: it's
// self-gated to the contract owner and not a destination for regular users.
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
      name: t("navigation.marketplace"),
      href: "/",
      current: pathname === "/",
      icon: "◫",
      iconSvg: svg(<><path d="M4 7h16l-1.5 12.5a1.5 1.5 0 0 1-1.5 1.5H7a1.5 1.5 0 0 1-1.5-1.5L4 7Z" /><path d="M9 10V6a3 3 0 0 1 6 0v4" /></>),
    },
    {
      name: t("navigation.launchBook"),
      href: "/upload",
      current: pathname === "/upload",
      icon: "✎",
      iconSvg: svg(<><path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4Z" /><path d="m13.5 6.5 4 4" /></>),
    },
    {
      name: t("navigation.myLibrary"),
      href: "/my-books",
      current: pathname === "/my-books",
      icon: "▤",
      iconSvg: svg(<><path d="M5 4.5A1.5 1.5 0 0 1 6.5 3H19v15H6.5A1.5 1.5 0 0 0 5 19.5v-15Z" /><path d="M5 19.5A1.5 1.5 0 0 0 6.5 21H19" /></>),
    },
    {
      name: t("navigation.authorDashboard"),
      href: "/author",
      current: pathname === "/author",
      icon: "◉",
      iconSvg: svg(<><circle cx="12" cy="8" r="3.5" /><path d="M5 20c.8-3.6 3.6-5.5 7-5.5s6.2 1.9 7 5.5" /></>),
    },
  ];

  return (
    <SharedHeader
      navigation={navigation}
      languageSwitcher={<LanguageSwitcher />}
      mobileLogoSrc="/card/logo-wordmark.png"
    />
  );
};
