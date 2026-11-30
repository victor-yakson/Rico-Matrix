"use client";

import { ConnectWallet } from "./ConnectWallet";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useEffect, useRef } from "react";
import Image from "next/image";
import { useTranslations } from "next-intl";

export type HeaderNavItem = {
  name: string;
  href: string;
  current: boolean;
  icon: string;
  /** Optional SVG icon for the mobile tab bar and More sheet; falls back to `icon`. */
  iconSvg?: React.ReactNode;
  external?: boolean;
  /** Open an external link in a new tab. */
  newTab?: boolean;
  badge?: string;
};

export type HeaderSocialLink = { name: string; href: string };

const DEFAULT_SOCIAL_LINKS: HeaderSocialLink[] = [
  { name: "Telegram", href: "https://t.me/ricomatrixdapp" },
  { name: "X", href: "https://x.com/rmdapp" },
  { name: "YouTube", href: "https://www.youtube.com/@ricomatrix" },
  { name: "TikTok", href: "https://tiktok.com/@ricomatrix" },
];

// Cross-app links (e.g. to the library or staking domain) render as plain
// anchors; same-app routes use next/link for client-side navigation.
const NavLink = ({
  item,
  className,
  children,
}: {
  item: HeaderNavItem;
  className: string;
  children: React.ReactNode;
}) =>
  item.external ? (
    <a
      href={item.href}
      className={className}
      {...(item.newTab ? { target: "_blank", rel: "noopener noreferrer" } : {})}
    >
      {children}
    </a>
  ) : (
    <Link href={item.href} className={className}>
      {children}
    </Link>
  );

export const Header = ({
  navigation,
  languageSwitcher,
  logoHref = "/",
  logoSrc = "/logo.png",
  brandName = "RicoMatrix",
  tagline = "Own. Resell. Earn.",
  socialLinks = DEFAULT_SOCIAL_LINKS,
  showConnectWallet = true,
  mobileLogoSrc,
  mobileTabCount = 4,
  desktopInlineCount = 6,
  onBeforeConnect,
}: {
  navigation: HeaderNavItem[];
  languageSwitcher?: React.ReactNode;
  logoHref?: string;
  logoSrc?: string;
  brandName?: string;
  tagline?: string;
  socialLinks?: HeaderSocialLink[];
  showConnectWallet?: boolean;
  /** Runs before the wallet window opens; call `proceed` to open it (see ConnectWallet). */
  onBeforeConnect?: (proceed: () => void) => void;
  /** Wide wordmark shown instead of the square logo on small screens. */
  mobileLogoSrc?: string;
  /** How many nav items sit in the mobile tab bar; the rest go in the More sheet. */
  mobileTabCount?: number;
  /** How many nav items sit inline in the desktop bar; the rest go in a "More" dropdown. */
  desktopInlineCount?: number;
}) => {
  const pathname = usePathname();
  const [mounted, setMounted] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const t = useTranslations("Header");

  const [scrolled, setScrolled] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const moreRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!moreOpen) return;
    const onDown = (e: MouseEvent) => {
      if (moreRef.current && !moreRef.current.contains(e.target as Node)) setMoreOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMoreOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [moreOpen]);

  useEffect(() => {
    setMounted(true);
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Close mobile menu when route changes
  useEffect(() => {
    setIsMobileMenuOpen(false);
    setMoreOpen(false);
  }, [pathname]);

  // Skeleton while mounting (avoids hydration mismatches)
  if (!mounted) {
    return (
      <header className="site-header">
        <div className="theme-container px-4">
          <div className="flex justify-between items-center h-16">
            <div className="flex items-center space-x-2">
              <div className="h-10 w-10 rounded-2xl border border-white/8 bg-white/6 animate-pulse" />
              <span className="text-xl font-semibold text-slate-100 hidden sm:block">
                RICO MATRIX
              </span>
              <span className="text-xl font-semibold text-slate-100 sm:hidden">
                RM
              </span>
            </div>
            <div className="h-10 w-32 rounded-2xl border border-white/8 bg-white/6 animate-pulse" />
          </div>
        </div>
      </header>
    );
}

  return (
    <>
      <header className={`site-header ${scrolled ? "site-header--scrolled" : ""}`}>
        <div className="theme-container px-4">
          <div className="flex min-h-14 lg:min-h-16 items-center justify-between gap-2 py-2 md:gap-3">
            <Link
              href={logoHref}
              className="group flex min-w-0 flex-shrink items-center gap-3"
            >
              {mobileLogoSrc && (
                // Wrapped in a span: the global unlayered `img { display: block }` beats Tailwind's lg:hidden on the img itself.
                <span className="lg:hidden">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={mobileLogoSrc} alt={t("logo.alt")} style={{ height: 28, width: "auto" }} />
                </span>
              )}
              <div className={`${mobileLogoSrc ? "hidden lg:block " : ""}relative overflow-hidden rounded-2xl border border-[rgba(241,210,133,0.22)] bg-[linear-gradient(135deg,rgba(241,210,133,0.1),rgba(66,137,255,0.16))] p-2 shadow-[0_14px_34px_rgba(0,0,0,0.32)] transition-transform duration-200 group-hover:-translate-y-0.5`}>
                <Image
                  src={logoSrc}
                  alt={t("logo.alt")}
                  width={34}
                  height={34}
                  className="object-contain"
                  priority
                />
              </div>
              <div className="hidden sm:block xl:hidden 2xl:block">
                <p className="text-[0.68rem] font-semibold uppercase tracking-[0.34em] text-[rgba(241,210,133,0.78)]">
                  {brandName}
                </p>
                <p className="text-sm text-slate-200/90">{tagline}</p>
              </div>
            </Link>

            <nav className="hidden xl:flex items-center gap-1 rounded-full border border-white/8 bg-[rgba(7,10,17,0.78)] px-2 py-1.5 shadow-[0_18px_44px_rgba(0,0,0,0.28)] backdrop-blur-xl">
              {navigation.slice(0, desktopInlineCount).map((item) => (
                <NavLink
                  key={item.name}
                  item={item}
                  className={`flex items-center rounded-full px-3.5 py-2 text-sm font-medium transition-all whitespace-nowrap border ${
                    item.current
                      ? "border-[rgba(241,210,133,0.3)] bg-[linear-gradient(135deg,rgba(241,210,133,0.14),rgba(66,137,255,0.18))] text-white shadow-[0_10px_24px_rgba(0,0,0,0.24)]"
                      : "border-transparent text-slate-400 hover:border-[rgba(107,184,255,0.2)] hover:bg-white/4 hover:text-[var(--primary)]"
                  }`}
                >
                  {item.name}
                  {item.badge && (
                    <span className="ml-1.5 rounded-full border border-[rgba(241,210,133,0.3)] bg-[rgba(241,210,133,0.1)] px-1.5 py-0.5 text-[0.55rem] font-semibold uppercase tracking-[0.12em] text-[rgba(241,210,133,0.9)]">
                      {item.badge}
                    </span>
                  )}
                </NavLink>
              ))}

              {navigation.length > desktopInlineCount && (
                <div className="relative" ref={moreRef}>
                  <button
                    type="button"
                    onClick={() => setMoreOpen((o) => !o)}
                    aria-expanded={moreOpen}
                    aria-haspopup="menu"
                    className={`flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-sm font-medium transition-all whitespace-nowrap ${
                      navigation.slice(desktopInlineCount).some((i) => i.current)
                        ? "border-[rgba(241,210,133,0.3)] bg-[linear-gradient(135deg,rgba(241,210,133,0.14),rgba(66,137,255,0.18))] text-white"
                        : moreOpen
                          ? "border-[rgba(107,184,255,0.2)] bg-white/4 text-[var(--primary)]"
                          : "border-transparent text-slate-400 hover:border-[rgba(107,184,255,0.2)] hover:bg-white/4 hover:text-[var(--primary)]"
                    }`}
                  >
                    {t("mobile.more")}
                    <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={`transition-transform ${moreOpen ? "rotate-180" : ""}`}>
                      <path d="m2 3.5 3 3 3-3" />
                    </svg>
                  </button>
                  {moreOpen && (
                    <div
                      role="menu"
                      className="absolute right-0 top-[calc(100%+12px)] z-50 w-56 rounded-2xl border border-[rgba(241,210,133,0.16)] bg-[rgba(9,11,17,0.97)] p-1.5 shadow-[0_24px_60px_rgba(0,0,0,0.6)] backdrop-blur-2xl"
                    >
                      {navigation.slice(desktopInlineCount).map((item) => (
                        <NavLink
                          key={item.name}
                          item={item}
                          className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                            item.current
                              ? "bg-[rgba(241,210,133,0.1)] text-[var(--primary)]"
                              : "text-slate-300 hover:bg-white/5 hover:text-[var(--primary)]"
                          }`}
                        >
                          <span className="flex h-5 w-5 items-center justify-center text-slate-400 [&>svg]:h-[18px] [&>svg]:w-[18px]">
                            {item.iconSvg ?? item.icon}
                          </span>
                          <span>{item.name}</span>
                          {item.badge && (
                            <span className="ml-auto rounded-full border border-[rgba(241,210,133,0.3)] bg-[rgba(241,210,133,0.1)] px-1.5 py-0.5 text-[0.55rem] font-semibold uppercase tracking-[0.12em] text-[rgba(241,210,133,0.9)]">
                              {item.badge}
                            </span>
                          )}
                        </NavLink>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </nav>

            <div className="flex shrink-0 items-center gap-2 md:gap-3">

              <div className="hidden lg:flex">
                {languageSwitcher}
              </div>

              {showConnectWallet && (
                <>
                  <div className="hidden sm:flex items-center">
                    <ConnectWallet beforeConnect={onBeforeConnect} />
                  </div>

                  <div className="flex sm:hidden items-center">
                    <ConnectWallet beforeConnect={onBeforeConnect} />
                  </div>
                </>
              )}

              <button
                onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
                className="hidden lg:flex xl:hidden h-11 w-11 items-center justify-center rounded-2xl border border-white/10 bg-white/4 text-slate-300 transition hover:border-[rgba(241,210,133,0.3)] hover:text-[var(--primary)]"
                aria-label={t("mobile.menuButton")}
              >
                <div className="w-6 h-6 flex flex-col justify-center space-y-1">
                  <span
                    className={`block h-0.5 w-6 bg-current transform transition duration-300 ease-in-out ${
                      isMobileMenuOpen ? "rotate-45 translate-y-1.5" : ""
                    }`}
                  />
                  <span
                    className={`block h-0.5 w-6 bg-current transition duration-300 ease-in-out ${
                      isMobileMenuOpen ? "opacity-0" : "opacity-100"
                    }`}
                  />
                  <span
                    className={`block h-0.5 w-6 bg-current transform transition duration-300 ease-in-out ${
                      isMobileMenuOpen ? "-rotate-45 -translate-y-1.5" : ""
                    }`}
                  />
                </div>
              </button>
            </div>
          </div>
        </div>

        {/* Mobile Navigation Menu */}
        {isMobileMenuOpen && (
          <div className="hidden lg:block xl:hidden border-t border-white/8 bg-[rgba(4,6,11,0.95)] shadow-[0_18px_40px_rgba(0,0,0,0.45)] backdrop-blur-xl">
            <nav className="theme-container max-h-[calc(100vh-9.5rem)] overflow-y-auto px-4 py-3 space-y-3 overscroll-contain">
              <div className="space-y-1">
                {navigation.map((item) => (
                  <NavLink
                    key={item.name}
                    item={item}
                    className={`flex items-center px-4 py-3.5 rounded-2xl text-base font-medium transition-all border ${
                      item.current
                        ? "border-[rgba(241,210,133,0.34)] bg-[linear-gradient(135deg,rgba(241,210,133,0.12),rgba(66,137,255,0.18))] text-white"
                        : "border-white/6 text-slate-300 hover:border-[rgba(107,184,255,0.24)] hover:bg-white/4 hover:text-[var(--primary)]"
                    }`}
                  >
                    <span>{item.name}</span>
                    {item.badge && (
                      <span className="ml-2 rounded-full border border-[rgba(241,210,133,0.3)] bg-[rgba(241,210,133,0.1)] px-2 py-0.5 text-[0.6rem] font-semibold uppercase tracking-[0.14em] text-[rgba(241,210,133,0.9)]">
                        {item.badge}
                      </span>
                    )}
                    {item.current && (
                      <span className="ml-auto h-2 w-2 rounded-full bg-[var(--primary)]" />
                    )}
                  </NavLink>
                ))}
              </div>

              <div className="border-t border-white/8 px-1 pt-4 pb-2">
                <p className="mb-3 px-3 text-xs uppercase tracking-[0.26em] text-slate-500">
                  {t("socials.connectWithUs")}
                </p>
                <div className="grid grid-cols-2 gap-2 px-3 sm:grid-cols-4">
                  {socialLinks.map((social) => (
                    <a
                      key={social.name}
                      href={social.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded-2xl border border-white/8 bg-white/4 px-3 py-3 text-sm text-slate-300 transition hover:border-[rgba(107,184,255,0.24)] hover:text-[var(--primary)]"
                      aria-label={social.name}
                    >
                      {social.name}
                    </a>
                  ))}
                </div>
                <div className="mt-3 px-3">
                  <a
                    href="mailto:info@ricomatrix.com"
                    className="flex items-center justify-center gap-2 rounded-2xl border border-white/8 bg-white/4 p-3 text-sm text-slate-300 transition hover:border-[rgba(241,210,133,0.24)] hover:text-[var(--primary)]"
                  >
                    <svg
                      className="w-4 h-4"
                      fill="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path d="M20 4H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 4l-8 5-8-5V6l8 5 8-5v2z" />
                    </svg>
                    info@ricomatrix.com
                  </a>
                </div>
              </div>

            </nav>
          </div>
        )}
      </header>

      {/* Mobile tab bar: a floating dock with the main destinations */}
      <nav
        className="fixed inset-x-0 bottom-0 z-40 px-3 pb-[max(10px,env(safe-area-inset-bottom))] lg:hidden"
        aria-label="Primary"
      >
        <div className="mx-auto flex max-w-md items-stretch justify-between rounded-[26px] border border-[rgba(241,210,133,0.14)] bg-[rgba(9,11,17,0.86)] p-1.5 shadow-[0_18px_50px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,236,196,0.06)] backdrop-blur-2xl">
          {navigation.slice(0, mobileTabCount).map((item) => (
            <NavLink
              key={item.name}
              item={item}
              className={`group relative flex min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-[20px] py-2 transition-colors ${
                item.current ? "text-[#120d04]" : "text-slate-400 active:text-[var(--primary)]"
              }`}
            >
              {item.current && (
                <span className="absolute inset-0 rounded-[20px] bg-[linear-gradient(135deg,#ffe2a1,#f1d285_45%,#d6a13c)] shadow-[0_8px_22px_-6px_rgba(241,210,133,0.6)]" />
              )}
              <span className="relative flex h-6 items-center justify-center text-lg leading-none">
                {item.iconSvg ?? item.icon}
              </span>
              <span className="relative max-w-full truncate px-1 text-[0.66rem] font-semibold tracking-wide">
                {item.name}
              </span>
            </NavLink>
          ))}
          <button
            type="button"
            onClick={() => setIsMobileMenuOpen(true)}
            className={`relative flex min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-[20px] py-2 transition-colors ${
              navigation.slice(mobileTabCount).some((item) => item.current)
                ? "text-[var(--primary)]"
                : "text-slate-400"
            }`}
            aria-expanded={isMobileMenuOpen}
          >
            <span className="flex h-6 items-center justify-center">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <circle cx="5" cy="12" r="1.8" />
                <circle cx="12" cy="12" r="1.8" />
                <circle cx="19" cy="12" r="1.8" />
              </svg>
            </span>
            <span className="text-[0.66rem] font-semibold tracking-wide">{t("mobile.more")}</span>
          </button>
        </div>
      </nav>

      {/* Mobile More sheet */}
      <div
        className={`fixed inset-0 z-[60] lg:hidden ${isMobileMenuOpen ? "" : "pointer-events-none"}`}
        aria-hidden={!isMobileMenuOpen}
      >
        <button
          type="button"
          aria-label={t("mobile.menuButton")}
          onClick={() => setIsMobileMenuOpen(false)}
          className={`absolute inset-0 bg-black/60 backdrop-blur-sm transition-opacity duration-300 ${
            isMobileMenuOpen ? "opacity-100" : "opacity-0"
          }`}
        />
        <div
          className={`absolute inset-x-0 bottom-0 max-h-[85vh] overflow-y-auto overscroll-contain rounded-t-[32px] border-t border-[rgba(241,210,133,0.18)] bg-[linear-gradient(180deg,#11141c,#07090e)] px-5 pb-[max(24px,env(safe-area-inset-bottom))] pt-3 shadow-[0_-30px_80px_rgba(0,0,0,0.7)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            isMobileMenuOpen ? "translate-y-0" : "translate-y-full"
          }`}
        >
          <div className="mx-auto mb-5 h-1.5 w-12 rounded-full bg-white/15" />
          <div className="grid grid-cols-3 gap-2.5">
            {navigation.map((item) => (
              <NavLink
                key={item.name}
                item={item}
                className={`flex flex-col items-center justify-center gap-2 rounded-2xl border px-2 py-4 text-center transition ${
                  item.current
                    ? "border-[rgba(241,210,133,0.45)] bg-[rgba(241,210,133,0.1)] text-[var(--primary)]"
                    : "border-white/8 bg-white/[0.03] text-slate-200 active:bg-white/[0.06]"
                }`}
              >
                <span className="flex h-7 items-center justify-center text-xl leading-none">
                  {item.iconSvg ?? item.icon}
                </span>
                <span className="text-xs font-medium leading-tight">{item.name}</span>
              </NavLink>
            ))}
          </div>

          {languageSwitcher && (
            <div className="mt-5 flex items-center justify-between rounded-2xl border border-white/8 bg-white/[0.03] px-4 py-3">
              <span className="text-sm text-slate-300">{t("mobile.language")}</span>
              {languageSwitcher}
            </div>
          )}

          <p className="mb-3 mt-6 text-[0.68rem] font-semibold uppercase tracking-[0.24em] text-slate-500">
            {t("socials.connectWithUs")}
          </p>
          <div className="grid grid-cols-4 gap-2">
            {socialLinks.map((social) => (
              <a
                key={social.name}
                href={social.href}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-xl border border-white/8 bg-white/[0.03] px-2 py-2.5 text-center text-xs text-slate-300"
              >
                {social.name}
              </a>
            ))}
          </div>
          <a
            href="mailto:info@ricomatrix.com"
            className="mt-2 flex items-center justify-center gap-2 rounded-xl border border-white/8 bg-white/[0.03] p-3 text-sm text-slate-300"
          >
            info@ricomatrix.com
          </a>
        </div>
      </div>

      {/* Room for the floating tab bar */}
      <style>{`
        @media (max-width: 1023px) {
          body {
            padding-bottom: calc(92px + env(safe-area-inset-bottom));
          }
        }
      `}</style>
    </>
  );
};
