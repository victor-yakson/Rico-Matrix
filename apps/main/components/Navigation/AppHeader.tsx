"use client";

import { Header as SharedHeader, type HeaderNavItem } from "@rico-matrix/ui";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { LanguageSwitcher } from "../Common/LanguageSwitcher";
import { useLeadGate } from "../Leads/LeadGate";

const svg = (path: React.ReactNode) => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {path}
  </svg>
);

const ICONS = {
  dashboard: svg(<><path d="M3 10.5 12 3l9 7.5" /><path d="M5 9.5V20h5v-6h4v6h5V9.5" /></>),
  packages: svg(<><path d="M12 3 3.5 7.5v9L12 21l8.5-4.5v-9L12 3Z" /><path d="M3.5 7.5 12 12l8.5-4.5M12 12v9" /></>),
  royalty: svg(<><path d="m3 8 4.5 4L12 5l4.5 7L21 8l-2 10H5L3 8Z" /></>),
  bonus: svg(<><path d="M8 4h8v5a4 4 0 0 1-8 0V4Z" /><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8 21h8M9 17h6" /></>),
  gift: svg(<><rect x="3.5" y="8" width="17" height="4" rx="1" /><path d="M5 12v8h14v-8M12 8v12" /><path d="M12 8c-1.8 0-4-.8-4-2.5S9.5 3 11 4.2C11.8 4.9 12 8 12 8Zm0 0c1.8 0 4-.8 4-2.5S14.5 3 13 4.2C12.2 4.9 12 8 12 8Z" /></>),
  skills: svg(<><path d="M2.5 8.5 12 4l9.5 4.5L12 13 2.5 8.5Z" /><path d="M6.5 10.5V15c0 1.5 2.5 3 5.5 3s5.5-1.5 5.5-3v-4.5" /></>),
  matrix: svg(<><circle cx="12" cy="5" r="2.2" /><circle cx="5" cy="18" r="2.2" /><circle cx="12" cy="18" r="2.2" /><circle cx="19" cy="18" r="2.2" /><path d="M12 7.2v8.6M10.6 6.8 6.2 16M13.4 6.8l4.4 9.2" /></>),
  bot: svg(<><rect x="4" y="8" width="16" height="11" rx="3" /><path d="M12 8V4.5M9 13.5h.01M15 13.5h.01M9.5 16.5h5M2.5 13v3M21.5 13v3" /><circle cx="12" cy="3.5" r="1" /></>),
  proof: svg(<><circle cx="11" cy="11" r="6.5" /><path d="m20 20-4.2-4.2" /><path d="m8.5 11 1.8 1.8 3.4-3.6" /></>),
  docs: svg(<><path d="M5 4.5A1.5 1.5 0 0 1 6.5 3H19v15H6.5A1.5 1.5 0 0 0 5 19.5v-15Z" /><path d="M5 19.5A1.5 1.5 0 0 0 6.5 21H19M9 7.5h6M9 11h6" /></>),
};

// Builds this app's nav config and passes it into the shared Header —
// keeps the shared component free of any app-specific routing/i18n.
export const Header = () => {
  const pathname = usePathname();
  const t = useTranslations("Header");
  const gate = useLeadGate();

  const navigation: HeaderNavItem[] = [
    // The first four appear in the mobile tab bar; the rest live under "More".
    { name: t("navigation.dashboard"), href: "/", current: pathname === "/", icon: "⌂", iconSvg: ICONS.dashboard },
    { name: t("navigation.chapters"), href: "/chapters", current: pathname === "/chapters", icon: "▤", iconSvg: ICONS.packages },
    { name: t("navigation.royalty"), href: "/royalty", current: pathname === "/royalty", icon: "◌", iconSvg: ICONS.royalty },
    { name: t("navigation.bonus"), href: "/bonus", current: pathname === "/bonus", icon: "🎁", iconSvg: ICONS.gift, badge: t("navigation.botBadge") },
    { name: t("navigation.teamBonus"), href: "/team-bonus", current: pathname === "/team-bonus", icon: "♛", iconSvg: ICONS.bonus },
    { name: t("navigation.matrix"), href: "/matrix", current: pathname === "/matrix", icon: "◉", iconSvg: ICONS.matrix },
    { name: t("navigation.bot"), href: "https://quantima.app", current: false, icon: "🤖", iconSvg: ICONS.bot, external: true, newTab: true, badge: t("navigation.botBadge") },
    { name: t("navigation.skills"), href: "/skills", current: pathname === "/skills", icon: "◈", iconSvg: ICONS.skills },
    { name: t("navigation.lookup"), href: "/proof", current: pathname === "/proof", icon: "⌕", iconSvg: ICONS.proof },
    { name: t("navigation.documentation"), href: "/documentation", current: pathname === "/documentation", icon: "≣", iconSvg: ICONS.docs },
  ];

  return (
    <SharedHeader
      navigation={navigation}
      onBeforeConnect={gate.require}
      languageSwitcher={<LanguageSwitcher />}
      mobileLogoSrc="/card/logo-wordmark.png"
    />
  );
};
