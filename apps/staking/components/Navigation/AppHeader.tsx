"use client";

import { Header as SharedHeader, type HeaderNavItem } from "@rico-matrix/ui";
import { TOKEN_APP_URL } from "@rico-matrix/contracts";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { LanguageSwitcher } from "../Common/LanguageSwitcher";

// Staking is standalone — its nav covers its own routes only. Token info
// lives in its own app (apps/token), so that entry links out.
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
      name: t("navigation.rico"),
      href: "/",
      current: pathname === "/",
      icon: "◎",
      iconSvg: svg(<><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="4" /><path d="M12 3.5v4.5M12 16v4.5" /></>),
    },
    {
      name: t("navigation.token"),
      href: TOKEN_APP_URL,
      current: false,
      icon: "⬡",
      iconSvg: svg(<><path d="M12 2.5 20.5 7.3v9.4L12 21.5l-8.5-4.8V7.3L12 2.5Z" /><path d="M9 12h6M12 9v6" /></>),
      external: true,
    },
  ];

  return (
    <SharedHeader
      navigation={navigation}
      languageSwitcher={<LanguageSwitcher />}
      mobileLogoSrc="/card/logo-wordmark.png"
      mobileTabCount={2}
    />
  );
};
