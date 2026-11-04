"use client";
/* eslint-disable @next/next/no-img-element */

import React, { memo, useEffect, useMemo, useState } from "react";
import { GlobalSalesTicker } from "@/components/Common/GlobalSalesTicker";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useTranslations } from "next-intl";
import MobileWalletConnector from "../Common/MobileWalletConnector";
import { LanguageSwitcher } from "../Common/LanguageSwitcher";
import WorldMap, { type WorldMapCountryStat } from "../WorldMap";
import styles from "./Landingpage.module.css";

type MapTotals = {
  uniqueVisitors: number;
  countries: number;
  topCountryName: string;
  topCountryVisitors: number;
};

const MemoizedMobileWalletConnector = memo(MobileWalletConnector);
const faqKeys = [
  "questions.0",
  "questions.1",
  "questions.2",
  "questions.3",
  "questions.4",
  "questions.5",
  "questions.6",
] as const;

const revealMotion = {
  hidden: { opacity: 0, y: 32 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.65, ease: [0.22, 1, 0.36, 1] as const },
  },
};

// Staggers the hero copy's children (badge, title, subtitle, CTAs) so they
// reveal one after another on load instead of all at once. Explicit
// initial/animate per element rather than variant propagation from a parent
// — simpler to reason about and avoids relying on a parent whose own
// hidden/visible states have nothing to animate.
function heroChild(index: number, reduceMotion: boolean | null) {
  return {
    initial: { opacity: 0, y: 32 },
    animate: { opacity: 1, y: 0 },
    transition: {
      duration: reduceMotion ? 0 : 0.65,
      delay: reduceMotion ? 0 : index * 0.12,
      ease: [0.22, 1, 0.36, 1] as const,
    },
  };
}

function FeatureIcon({ kind }: { kind: "skills" | "library" | "token" | "airdrop" | "staking" | "royalty" }) {
  const common: React.SVGProps<SVGSVGElement> = { width: 22, height: 22, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.6, strokeLinecap: "round", strokeLinejoin: "round" };

  switch (kind) {
    case "skills":
      return (
        <svg {...common}>
          <path d="M4 6.5 12 3l8 3.5-8 3.5L4 6.5Z" />
          <path d="M7 9v5.5c0 1.7 2.2 3.5 5 3.5s5-1.8 5-3.5V9" />
          <path d="M20 6.5V12" />
        </svg>
      );
    case "library":
      return (
        <svg {...common}>
          <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21V5.5Z" />
          <path d="M8 7h7" />
          <path d="M8 11h9" />
          <path d="M8 15h6" />
        </svg>
      );
    case "token":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="8" />
          <path d="M9.5 9.5c.5-1 1.4-1.5 2.7-1.5 1.9 0 3 1 3 2.4 0 1.2-.8 2-2.2 2.4l-1 .3c-.8.2-1.3.6-1.5 1.4" />
          <path d="M12 17h.01" />
        </svg>
      );
    case "airdrop":
      return (
        <svg {...common}>
          <path d="M12 3v12" />
          <path d="M7 10.5 12 15l5-4.5" />
          <path d="M4 18.5c1.8 1.7 4.4 2.5 8 2.5s6.2-.8 8-2.5" />
        </svg>
      );
    case "staking":
      return (
        <svg {...common}>
          <path d="M12 3 5 7v5c0 4 2.5 6.9 7 9 4.5-2.1 7-5 7-9V7l-7-4Z" />
          <path d="M9.5 12.5 11 14l3.5-4" />
        </svg>
      );
    case "royalty":
      return (
        <svg {...common}>
          <path d="M5 18 8.5 8l3.5 6 3.5-8 3.5 12" />
          <path d="M4 20h16" />
        </svg>
      );
    default:
      return null;
  }
}

function SectionHeading({ kicker, title, subtitle, align = "center" }: { kicker: string; title: string; subtitle?: string; align?: "center" | "left" }) {
  return (
    <div className={`${styles.sectionHead} ${align === "left" ? styles.sectionHeadLeft : ""}`}>
      <span className={styles.sectionKicker}>{kicker}</span>
      <h2 className={styles.sectionTitle}>{title}</h2>
      {subtitle ? <p className={styles.sectionSubtitle}>{subtitle}</p> : null}
    </div>
  );
}

// Two offset SVG wave layers drifting left/right at different speeds — the
// translation is animated, not the path shape, so it's a cheap GPU transform
// rather than a per-frame path recalculation.
function WaveDivider() {
  const shouldReduceMotion = useReducedMotion();

  return (
    <div className={styles.waveDivider} aria-hidden="true">
      <motion.svg
        className={styles.waveLayerBack}
        viewBox="0 0 1440 140"
        preserveAspectRatio="none"
        animate={shouldReduceMotion ? undefined : { x: ["3%", "-3%", "3%"] }}
        transition={{ duration: 15, repeat: Infinity, ease: "easeInOut" }}
      >
        <path
          d="M0 88 C220 40 460 132 720 84 C980 36 1220 118 1440 70 L1440 140 L0 140 Z"
          fill="none"
          stroke="var(--rm-gold)"
          strokeOpacity="0.3"
          strokeWidth="2"
        />
      </motion.svg>

      <motion.svg
        className={styles.waveLayerFront}
        viewBox="0 0 1440 140"
        preserveAspectRatio="none"
        animate={shouldReduceMotion ? undefined : { x: ["-3%", "3%", "-3%"] }}
        transition={{ duration: 12, repeat: Infinity, ease: "easeInOut" }}
      >
        <defs>
          <linearGradient id="landingWaveGlow" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="var(--rm-amber)" stopOpacity="0" />
            <stop offset="50%" stopColor="var(--rm-gold)" stopOpacity="0.9" />
            <stop offset="100%" stopColor="var(--rm-amber)" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path
          d="M0 72 C180 18 360 122 540 70 C720 18 900 110 1080 70 C1260 32 1350 56 1440 34 L1440 140 L0 140 Z"
          fill="var(--rm-bg)"
        />
        <path
          d="M0 72 C180 18 360 122 540 70 C720 18 900 110 1080 70 C1260 32 1350 56 1440 34"
          fill="none"
          stroke="url(#landingWaveGlow)"
          strokeWidth="2.5"
        />
      </motion.svg>
    </div>
  );
}

function FaqItem({ question, answer }: { question: string; answer: string }) {
  const [open, setOpen] = useState(false);

  return (
    <div className={`${styles.faqItem} ${open ? styles.faqItemOpen : ""}`}>
      <button
        type="button"
        className={styles.faqButton}
        onClick={() => setOpen((current) => !current)}
        aria-expanded={open}
      >
        <span>{question}</span>
        <span className={styles.faqIcon} aria-hidden="true">
          <span className={styles.faqBarHorizontal} />
          <span className={styles.faqBarVertical} />
        </span>
      </button>
      <div className={styles.faqAnswerWrap}>
        <div className={styles.faqAnswer}>{answer}</div>
      </div>
    </div>
  );
}

function CounterChip({ value, label, delay = 0 }: { value: string; label: string; delay?: number }) {
  const [displayValue, setDisplayValue] = useState(value);
  const [hasAnimated, setHasAnimated] = useState(false);
  const shouldReduceMotion = useReducedMotion();

  useEffect(() => {
    const numericMatch = value.match(/^(\d+)(\+)?$/);
    if (!numericMatch || shouldReduceMotion) {
      setDisplayValue(value);
      return;
    }

    const target = Number(numericMatch[1]);
    const suffix = numericMatch[2] ?? "";
    const observer = new IntersectionObserver(
      (entries) => {
        const [entry] = entries;
        if (!entry?.isIntersecting || hasAnimated) return;
        setHasAnimated(true);

        let frameId = 0;
        const startedAt = performance.now() + delay;
        const duration = 1200;

        const tick = (now: number) => {
          if (now < startedAt) {
            frameId = window.requestAnimationFrame(tick);
            return;
          }

          const progress = Math.min((now - startedAt) / duration, 1);
          const eased = 1 - Math.pow(1 - progress, 3);
          const current = Math.round(target * eased);
          setDisplayValue(`${current}${suffix}`);
          if (progress < 1) frameId = window.requestAnimationFrame(tick);
        };

        frameId = window.requestAnimationFrame(tick);
        observer.disconnect();

        return () => window.cancelAnimationFrame(frameId);
      },
      { threshold: 0.35 }
    );

    const element = document.getElementById(`counter-${label}`);
    if (element) observer.observe(element);
    return () => observer.disconnect();
  }, [delay, hasAnimated, label, shouldReduceMotion, value]);

  return (
    <div id={`counter-${label}`} className={styles.counterCell}>
      <strong className={styles.counterValue}>{displayValue}</strong>
      <span className={styles.counterLabel}>{label}</span>
    </div>
  );
}

function MatrixNode({ label, variant }: { label: string; variant: "you" | "direct" | "spillover" }) {
  return (
    <div className={`${styles.matrixNode} ${styles[`matrixNode${variant[0].toUpperCase()}${variant.slice(1)}`]}`}>
      <span className={styles.matrixNodeCore} />
      <span className={styles.matrixNodeLabel}>{label}</span>
    </div>
  );
}

export default function RicoMatrixLandingPage() {
  const t = useTranslations("LandingPage");
  const shouldReduceMotion = useReducedMotion();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [wordIndex, setWordIndex] = useState(0);
  const [matrixMode, setMatrixMode] = useState<"x3" | "x6">("x3");
  const [mapStats, setMapStats] = useState<WorldMapCountryStat[]>([]);
  const [mapTotals, setMapTotals] = useState<MapTotals>({
    uniqueVisitors: 0,
    countries: 0,
    topCountryName: "—",
    topCountryVisitors: 0,
  });
  const [mapState, setMapState] = useState<"loading" | "ready" | "empty" | "error">("loading");
  const [cursor, setCursor] = useState({ x: 0, y: 0, visible: false });

  const heroWords = useMemo(
    () => [t("heroTyping.words.0"), t("heroTyping.words.1"), t("heroTyping.words.2")],
    [t]
  );

  const navLinks = useMemo(
    () => [
      { id: "franchise-visuals", label: t("nav.franchiseDeck") },
      { id: "ecosystem", label: t("nav.ecosystem") },
      { id: "skills", label: t("nav.skills") },
      { id: "levels", label: t("nav.levels") },
      { id: "faq", label: t("nav.faq") },
    ],
    [t]
  );

  const franchiseSlides = useMemo(
    () => [
      {
        src: "/franchise/protocol-overview-03.png",
        title: t("franchiseDeck.items.0.title"),
        description: t("franchiseDeck.items.0.description"),
        badge: t("franchiseDeck.items.0.badge"),
      },
      {
        src: "/franchise/networks-05.png",
        title: t("franchiseDeck.items.1.title"),
        description: t("franchiseDeck.items.1.description"),
        badge: t("franchiseDeck.items.1.badge"),
      },
      {
        src: "/franchise/license-ladder-12.png",
        title: t("franchiseDeck.items.2.title"),
        description: t("franchiseDeck.items.2.description"),
        badge: t("franchiseDeck.items.2.badge"),
      },
      {
        src: "/franchise/royalty-vault-19.png",
        title: t("franchiseDeck.items.3.title"),
        description: t("franchiseDeck.items.3.description"),
        badge: t("franchiseDeck.items.3.badge"),
      },
      {
        src: "/franchise/onboarding-20.png",
        title: t("franchiseDeck.items.4.title"),
        description: t("franchiseDeck.items.4.description"),
        badge: t("franchiseDeck.items.4.badge"),
      },
    ],
    [t]
  );

  const heroChips = useMemo(
    () => [
      { value: t("proof.stats.0.value"), label: t("proof.stats.0.label") },
      { value: t("proof.stats.1.value"), label: t("proof.stats.1.label") },
      { value: "X3 + X6", label: t("matrixOverview.title") },
      { value: "RICO", label: t("matrixOverview.footer.farming") },
    ],
    [t]
  );

  const counterStats = useMemo(
    () => [
      { value: t("proof.stats.0.value"), label: t("proof.stats.0.label") },
      { value: t("proof.stats.1.value"), label: t("proof.stats.1.label") },
      { value: t("proof.stats.2.value"), label: t("proof.stats.2.label") },
    ],
    [t]
  );

  const ecosystemCards = useMemo(
    () => [
      { kind: "skills" as const, kicker: t("ecosystem.cards.skills.kicker"), title: t("ecosystem.cards.skills.title"), description: t("ecosystem.cards.skills.description") },
      { kind: "token" as const, kicker: t("ecosystem.cards.token.kicker"), title: t("ecosystem.cards.token.title"), description: t("ecosystem.cards.token.description") },
      { kind: "royalty" as const, kicker: t("ecosystem.cards.royalty.kicker"), title: t("ecosystem.cards.royalty.title"), description: t("ecosystem.cards.royalty.description") },
    ],
    [t]
  );

  const accessMilestones = useMemo(
    () => [
      { step: t("access.steps.0.step"), title: t("access.steps.0.title"), description: t("access.steps.0.description") },
      { step: t("access.steps.1.step"), title: t("access.steps.1.title"), description: t("access.steps.1.description") },
      { step: t("access.steps.2.step"), title: t("access.steps.2.title"), description: t("access.steps.2.description") },
    ],
    [t]
  );

  // YouTube Shorts IDs are static (not user-facing copy), only the labels
  // are translated.
  const tutorialVideos = useMemo(
    () => [
      { id: "hx40ES2IyoE", title: t("tutorials.videos.0.title"), description: t("tutorials.videos.0.description") },
      { id: "0z-COgK37ak", title: t("tutorials.videos.1.title"), description: t("tutorials.videos.1.description") },
      { id: "ODy9463TFjw", title: t("tutorials.videos.2.title"), description: t("tutorials.videos.2.description") },
    ],
    [t]
  );

  const skillsPoints = useMemo(
    () => [t("skills.points.0"), t("skills.points.1"), t("skills.points.2"), t("skills.points.3"), t("skills.points.4")],
    [t]
  );

  const tokenUtilityCards = useMemo(
    () => [t("tokenUtility.cards.0"), t("tokenUtility.cards.1"), t("tokenUtility.cards.2"), t("tokenUtility.cards.3")],
    [t]
  );

  const pricingCards = useMemo(
    () =>
      Array.from({ length: 12 }, (_, index) => {
        const level = index + 1;
        return {
          level,
          title: t(`levels.chapters.level${level}`),
          price: t(`levels.prices.level${level}`),
          description: t(`levels.descriptions.level${level}`),
        };
      }),
    [t]
  );

  const footerLinks = useMemo(
    () => [
      { label: t("footer.links.website"), href: "https://ricomatrix.com/" },
      { label: t("footer.links.whitepaper"), href: "https://rico-token.gitbook.io/rico" },
      { label: t("footer.links.telegram"), href: "https://t.me/ricomatrixdapp" },
      { label: t("footer.links.twitter"), href: "https://x.com/rmdapp" },
      { label: t("footer.links.youtube"), href: "https://www.youtube.com/@ricomatrix" },
      { label: "Email", href: "mailto:info@ricomatrix.com" },
    ],
    [t]
  );

  const stars = useMemo(
    () =>
      Array.from({ length: 22 }, (_, index) => ({
        id: index,
        left: `${(index * 11 + 7) % 100}%`,
        top: `${(index * 17 + 13) % 100}%`,
        delay: `${(index % 8) * 0.6}s`,
        size: `${index % 3 === 0 ? 3 : 2}px`,
      })),
    []
  );

  useEffect(() => {
    if (typeof window === "undefined" || shouldReduceMotion) return;
    const mq = window.matchMedia("(max-width: 767px)");
    if (mq.matches) {
      setWordIndex(0);
      return;
    }
    const id = window.setInterval(() => {
      setWordIndex((current) => (current + 1) % heroWords.length);
    }, 3600);
    return () => window.clearInterval(id);
  }, [heroWords.length, shouldReduceMotion]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const loadStats = async () => {
      try {
        setMapState("loading");
        const response = await fetch("/api/stats", { cache: "no-store" });
        if (!response.ok) {
          setMapState("error");
          return;
        }
        const payload = await response.json();
        const data: WorldMapCountryStat[] = payload?.data ?? [];
        const totals = payload?.totals ?? {};
        const uniqueVisitors = typeof totals.unique_visitors !== "undefined"
          ? Number(totals.unique_visitors)
          : data.reduce((sum, item) => sum + Number(item.unique_visitors || 0), 0);
        const countries = typeof totals.countries !== "undefined" ? Number(totals.countries) : data.length;
        const topCountryName = typeof totals.top_country_name === "string" && totals.top_country_name ? totals.top_country_name : data[0]?.country_name || "—";
        const topCountryVisitors = typeof totals.top_country_visitors !== "undefined" ? Number(totals.top_country_visitors) : Number(data[0]?.unique_visitors || 0);
        setMapStats(data);
        setMapTotals({ uniqueVisitors, countries, topCountryName, topCountryVisitors });
        setMapState(data.length ? "ready" : "empty");
      } catch {
        setMapState("error");
      }
    };

    void loadStats();
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mediaQuery = window.matchMedia("(pointer: fine)");
    if (!mediaQuery.matches) return;

    const handleMove = (event: MouseEvent) => {
      setCursor({ x: event.clientX, y: event.clientY, visible: true });
    };
    const handleLeave = () => setCursor((current) => ({ ...current, visible: false }));

    window.addEventListener("mousemove", handleMove);
    window.addEventListener("mouseleave", handleLeave);
    return () => {
      window.removeEventListener("mousemove", handleMove);
      window.removeEventListener("mouseleave", handleLeave);
    };
  }, []);

  const closeDrawer = () => setMobileNavOpen(false);

  return (
    <div className={styles.page} id="top">
      <div className={styles.ambientBackdrop} aria-hidden="true" />
      <div className={styles.gridBackdrop} aria-hidden="true" />
      <div className={styles.orbOne} aria-hidden="true" />
      <div className={styles.orbTwo} aria-hidden="true" />
      <div className={styles.cursorGlow} style={{ opacity: cursor.visible ? 1 : 0, transform: `translate(${cursor.x}px, ${cursor.y}px)` }} />
      <div className={styles.cursorDot} style={{ opacity: cursor.visible ? 1 : 0, transform: `translate(${cursor.x}px, ${cursor.y}px)` }} />

      <header className={styles.navbar}>
        <button type="button" className={styles.logoButton} onClick={() => document.getElementById("top")?.scrollIntoView({ behavior: "smooth" })} aria-label="Rico Matrix home">
          <span className={styles.logoHalo} aria-hidden="true" />
          <img src="/logo.png" alt="Rico Matrix" className={styles.logoImage} />
          {/* <span className={styles.logoText}>RicoMatrix</span> */}
        </button>

        <nav className={styles.desktopNav} aria-label="Landing page navigation">
          {navLinks.map((link) => (
            <a key={link.id} href={`#${link.id}`} className={styles.navLink}>
              {link.label}
            </a>
          ))}
        </nav>

        <div className={styles.navActions}>
          <div className={styles.navControl}><LanguageSwitcher /></div>
          <MemoizedMobileWalletConnector
            variant="compact"
            className={styles.walletSlot}
            buttonClassName={styles.walletButtonSkin}
            desktopButtonLabel={t("activateLevel")}
            mobileButtonLabel={t("activateLevel")}
          />
          <button
            type="button"
            className={`${styles.navToggle} ${mobileNavOpen ? styles.navToggleOpen : ""}`}
            onClick={() => setMobileNavOpen((current) => !current)}
            aria-label="Toggle navigation"
            aria-expanded={mobileNavOpen}
          >
            <span />
            <span />
            <span />
          </button>
        </div>
      </header>

      <AnimatePresence>
        {mobileNavOpen ? (
          <>
            <motion.button
              type="button"
              className={styles.drawerBackdrop}
              onClick={closeDrawer}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              aria-label="Close navigation menu"
            />
            <motion.nav
              className={styles.mobileDrawer}
              initial={{ opacity: 0, x: 36 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 36 }}
              transition={{ duration: 0.3, ease: "easeOut" }}
              aria-label="Mobile navigation"
            >
              <div className={styles.mobileDrawerTop}>
                <span className={styles.sectionKicker}>{t("heroBadge")}</span>
                <button type="button" className={styles.drawerClose} onClick={closeDrawer} aria-label="Close menu">
                  ×
                </button>
              </div>
              <div className={styles.mobileDrawerLinks}>
                {navLinks.map((link) => (
                  <a key={link.id} href={`#${link.id}`} onClick={closeDrawer} className={styles.mobileLink}>
                    {link.label}
                  </a>
                ))}
              </div>
              <a href="https://rico-token.gitbook.io/rico" target="_blank" rel="noreferrer" className={styles.drawerExternal}>
                {t("footer.links.whitepaper")}
              </a>
            </motion.nav>
          </>
        ) : null}
      </AnimatePresence>

      <main className={styles.main}>
        <section className={`${styles.section} ${styles.heroSection}`}>
          <div className={styles.container}>
            <div className={styles.heroGrid}>
              <div className={styles.heroCopy}>
                <motion.div {...heroChild(0, shouldReduceMotion)} className={styles.badgeRow}>
                  <span className={styles.liveBadge}>{t("launchInfo.launching")}</span>
                </motion.div>
                <motion.div {...heroChild(1, shouldReduceMotion)} className={styles.glitchTag} aria-label="Read Earn Own">
                  <span>READ • EARN • OWN</span>
                </motion.div>
                <motion.h1 {...heroChild(2, shouldReduceMotion)} className={styles.heroTitle}>{t("title")}</motion.h1>
                <motion.p {...heroChild(3, shouldReduceMotion)} className={styles.heroDynamicLine}>
                  {t("heroTyping.prefix")} {" "}
                  <AnimatePresence mode="wait">
                    <motion.span
                      key={heroWords[wordIndex]}
                      className={styles.heroWord}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -10 }}
                      transition={{ duration: shouldReduceMotion ? 0 : 0.35 }}
                    >
                      {heroWords[wordIndex]}
                    </motion.span>
                  </AnimatePresence>
                  {" "}{t("heroTyping.suffix")}
                </motion.p>
                <motion.p {...heroChild(4, shouldReduceMotion)} className={styles.heroSubtitle}>{t("subtitle")}</motion.p>

                <motion.div {...heroChild(5, shouldReduceMotion)} className={styles.heroMetaPills}>
                  <span className={styles.heroMiniPill}>{t("launchInfo.badges.decentralized")}</span>
                  <span className={styles.heroMiniPill}>{t("launchInfo.badges.omnichain")}</span>
                  <span className={styles.heroMiniPill}>{t("launchInfo.badges.earnings")}</span>
                  <span className={styles.heroMiniPill}>{t("launchInfo.badges.royalty")}</span>
                </motion.div>

                <motion.div {...heroChild(6, shouldReduceMotion)} className={styles.heroCtas}>
                  <MemoizedMobileWalletConnector
                    className={styles.heroWalletSlot}
                    buttonClassName={styles.heroWalletSkin}
                    desktopButtonLabel={t("activateLevel")}
                    mobileButtonLabel={t("activateLevel")}
                  />
                  <a href="#ecosystem" className={styles.secondaryCta}>
                    {t("exploreEcosystem")}
                  </a>
                </motion.div>

                {/* <div className={styles.heroChipRow}>
                  {heroChips.map((chip) => (
                    <div key={chip.label} className={styles.heroChip}>
                      <strong>{chip.value}</strong>
                      <span>{chip.label}</span>
                    </div>
                  ))}
                </div> */}
              </div>

              <motion.div initial="hidden" animate="visible" variants={revealMotion} className={styles.heroVisual}>
                <div className={styles.heroVisualShell}>
                  <div className={styles.heroSceneGlow} aria-hidden="true" />
                  <div className={styles.starField} aria-hidden="true">
                    {stars.map((star) => (
                      <span key={star.id} className={styles.star} style={{ left: star.left, top: star.top, animationDelay: star.delay, width: star.size, height: star.size }} />
                    ))}
                  </div>
                  <div className={styles.heroWireframe} aria-hidden="true" />
                  <div className={styles.bookStack}>
                    {Array.from({ length: 9 }, (_, index) => (
                      <div key={index} className={styles.bookTile} style={{ ["--tile-index" as never]: index } as React.CSSProperties}>
                        <span className={styles.bookTileEdge} />
                        <span className={styles.bookTileLabel}>{index === 4 ? "RM CORE" : `NODE ${index + 1}`}</span>
                      </div>
                    ))}
                  </div>
                  <div className={styles.heroVisualCard}>
                    <span className={styles.visualCardKicker}>{t("matrixOverview.blockchain")}</span>
                    <strong>{t("matrixOverview.title")}</strong>
                    <p>{t("matrixOverview.subtitle")}</p>
                  </div>
                </div>
              </motion.div>
            </div>
          </div>
        </section>

        <WaveDivider />

        <section className={styles.counterBarSection}>
          <div className={styles.containerWide}>
            <GlobalSalesTicker className="mb-4" />
            <div className={styles.counterBar}>
              {counterStats.map((item, index) => (
                <CounterChip key={item.label} value={item.value} label={item.label} delay={index * 80} />
              ))}
            </div>
          </div>
        </section>

        <motion.section id="videos" className={`${styles.section} ${styles.sectionTight}`} initial="hidden" whileInView="visible" viewport={{ once: true, amount: 0.2 }} variants={revealMotion}>
          <div className={styles.container}>
            <div className={styles.videoPanel}>
              <div className={styles.videoFrame}>
                <iframe
                  src="https://www.youtube.com/embed/ZhBtH28m3es"
                  title={t("media.title")}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                  referrerPolicy="strict-origin-when-cross-origin"
                  allowFullScreen
                />
              </div>
              <div className={styles.videoCopy}>
                <SectionHeading kicker={t("media.kicker")} title={t("media.title")} subtitle={t("media.subtitle")} align="left" />
                <div className={styles.videoPointList}>
                  {[t("media.items.book"), t("media.items.dashboard"), t("media.items.mobile")].map((item) => (
                    <div key={item} className={styles.videoPoint}>
                      <span className={styles.videoPointDot} aria-hidden="true" />
                      <span>{item}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </motion.section>

        <motion.section id="franchise-visuals" className={`${styles.section} ${styles.sectionTight}`} initial="hidden" whileInView="visible" viewport={{ once: true, amount: 0.15 }} variants={revealMotion}>
          <div className={styles.container}>
            <SectionHeading kicker={t("franchiseDeck.kicker")} title={t("franchiseDeck.title")} subtitle={t("franchiseDeck.subtitle")} />
            <div className={styles.franchiseDeckGrid}>
              {franchiseSlides.map((slide, index) => (
                <article key={slide.src} className={`${styles.franchiseDeckCard} ${index === 0 ? styles.franchiseDeckCardFeatured : ""}`}>
                  <div className={styles.franchiseDeckImageWrap}>
                    <img
                      src={slide.src}
                      alt={slide.title}
                      loading={index === 0 ? "eager" : "lazy"}
                      className={styles.franchiseDeckImage}
                    />
                  </div>
                  <div className={styles.franchiseDeckMeta}>
                    <span className={styles.franchiseDeckBadge}>{slide.badge}</span>
                    <h3>{slide.title}</h3>
                    <p>{slide.description}</p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </motion.section>

        <motion.section id="ecosystem" className={styles.section} initial="hidden" whileInView="visible" viewport={{ once: true, amount: 0.15 }} variants={revealMotion}>
          <div className={styles.container}>
            <SectionHeading kicker={t("ecosystem.kicker")} title={t("ecosystem.title")} subtitle={t("ecosystem.subtitle")} />
            <div className={styles.featureGrid}>
              {ecosystemCards.map((card) => (
                <div key={card.title} className={styles.featureCard}>
                  <div className={styles.featureIconWrap}><FeatureIcon kind={card.kind} /></div>
                  <span className={styles.featureKicker}>{card.kicker}</span>
                  <h3 className={styles.featureTitle}>{card.title}</h3>
                  <p className={styles.featureDescription}>{card.description}</p>
                </div>
              ))}
            </div>
          </div>
        </motion.section>

        <motion.section id="access" className={styles.section} initial="hidden" whileInView="visible" viewport={{ once: true, amount: 0.18 }} variants={revealMotion}>
          <div className={styles.container}>
            <SectionHeading kicker={t("access.kicker")} title={t("access.title")} subtitle={t("access.subtitle")} />
            <div className={styles.pyramidWrap}>
              <div className={styles.pyramidLine} aria-hidden="true" />
              <div className={styles.pyramidGrid}>
                {accessMilestones.map((item, index) => (
                  <div key={item.step} className={`${styles.pyramidCard} ${styles[`pyramidCard${index + 1}`]}`}>
                    <span className={styles.pyramidStep}>{item.step}</span>
                    <h3>{item.title}</h3>
                    <p>{item.description}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </motion.section>

        <motion.section id="skills" className={styles.section} initial="hidden" whileInView="visible" viewport={{ once: true, amount: 0.18 }} variants={revealMotion}>
          <div className={styles.container}>
            <div className={styles.splitPanel}>
              <div className={styles.splitPrimary}>
                <SectionHeading kicker={t("skills.kicker")} title={t("skills.title")} subtitle={t("skills.subtitle")} align="left" />
                <div className={styles.tagCloud}>
                  {skillsPoints.map((point) => (
                    <span key={point} className={styles.tagChip}>{point}</span>
                  ))}
                </div>
              </div>
              <div className={styles.statementCard}>
                <span className={styles.statementKicker}>{t("skills.sideCard.kicker")}</span>
                <h3>{t("skills.sideCard.title")}</h3>
                <p>{t("skills.sideCard.description")}</p>
              </div>
            </div>
          </div>
        </motion.section>

        <motion.section className={`${styles.section} ${styles.sectionTight}`} initial="hidden" whileInView="visible" viewport={{ once: true, amount: 0.2 }} variants={revealMotion}>
          <div className={styles.container}>
            <SectionHeading kicker={t("tokenUtility.kicker")} title={t("tokenUtility.title")} subtitle={t("tokenUtility.subtitle")} />
            <div className={styles.utilityRibbon}>
              {tokenUtilityCards.map((item) => (
                <div key={item} className={styles.utilityCard}>{item}</div>
              ))}
            </div>
          </div>
        </motion.section>

        <motion.section id="how" className={styles.section} initial="hidden" whileInView="visible" viewport={{ once: true, amount: 0.2 }} variants={revealMotion}>
          <div className={styles.container}>
            <SectionHeading kicker={t("howItWorks.kicker")} title={t("howItWorks.title")} subtitle={t("howItWorks.subtitle")} />
            <div className={styles.stepsTrack}>
              <div className={styles.stepsConnector} aria-hidden="true" />
              {(["step1", "step2", "step3"] as const).map((key, index) => (
                <div key={key} className={styles.stepCard}>
                  <span className={styles.stepIndex}>{t(`howItWorks.steps.${key}.index`)}</span>
                  <h3>{t(`howItWorks.steps.${key}.title`)}</h3>
                  <p>{t(`howItWorks.steps.${key}.description`)}</p>
                </div>
              ))}
            </div>
          </div>
        </motion.section>

        <motion.section id="tutorials" className={styles.section} initial="hidden" whileInView="visible" viewport={{ once: true, amount: 0.15 }} variants={revealMotion}>
          <div className={styles.container}>
            <SectionHeading kicker={t("tutorials.kicker")} title={t("tutorials.title")} subtitle={t("tutorials.subtitle")} />
            <div className={styles.tutorialGrid}>
              {tutorialVideos.map((video, index) => (
                <a
                  key={video.id}
                  href={`https://youtube.com/shorts/${video.id}`}
                  target="_blank"
                  rel="noreferrer"
                  className={styles.tutorialCard}
                >
                  <div className={styles.tutorialThumb}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={`https://img.youtube.com/vi/${video.id}/hqdefault.jpg`}
                      alt={video.title}
                      loading="lazy"
                    />
                    <div className={styles.tutorialPlay} aria-hidden="true">
                      <span>
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                          <path d="M8 5v14l11-7z" />
                        </svg>
                      </span>
                    </div>
                  </div>
                  <div className={styles.tutorialMeta}>
                    <span className={styles.tutorialStep}>{index + 1}</span>
                    <div>
                      <h3>{video.title}</h3>
                      <p>{video.description}</p>
                    </div>
                  </div>
                  <span className={styles.tutorialWatch}>{t("tutorials.watchLabel")}</span>
                </a>
              ))}
            </div>
          </div>
        </motion.section>

        <motion.section className={styles.section} initial="hidden" whileInView="visible" viewport={{ once: true, amount: 0.2 }} variants={revealMotion}>
          <div className={styles.container}>
            <div className={styles.matrixPanel}>
              <div className={styles.matrixHeader}>
                <SectionHeading
                  kicker={matrixMode === "x3" ? t("visuals.x3.kicker") : t("visuals.x6.kicker")}
                  title={matrixMode === "x3" ? t("visuals.x3.title") : t("visuals.x6.title")}
                  subtitle={matrixMode === "x3" ? t("visuals.x3.note") : t("visuals.x6.note")}
                  align="left"
                />
                <div className={styles.matrixToggle}>
                  <button
                    type="button"
                    className={`${styles.matrixToggleButton} ${matrixMode === "x3" ? styles.matrixToggleButtonActive : ""}`}
                    onClick={() => setMatrixMode("x3")}
                  >
                    X3
                  </button>
                  <button
                    type="button"
                    className={`${styles.matrixToggleButton} ${matrixMode === "x6" ? styles.matrixToggleButtonActive : ""}`}
                    onClick={() => setMatrixMode("x6")}
                  >
                    X6
                  </button>
                </div>
              </div>

              <AnimatePresence mode="wait">
                {matrixMode === "x3" ? (
                  <motion.div key="x3" className={styles.matrixStage} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}>
                    <div className={styles.matrixColumn}>
                      <MatrixNode label="You" variant="you" />
                    </div>
                    <div className={styles.matrixConnectorsX3} aria-hidden="true">
                      <span />
                      <span />
                      <span />
                    </div>
                    <div className={styles.matrixRowThree}>
                      <MatrixNode label="Direct" variant="direct" />
                      <MatrixNode label="Direct" variant="direct" />
                      <MatrixNode label="Direct" variant="direct" />
                    </div>
                  </motion.div>
                ) : (
                  <motion.div key="x6" className={styles.matrixStage} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}>
                    <div className={styles.matrixColumn}>
                      <MatrixNode label="You" variant="you" />
                    </div>
                    <div className={styles.matrixConnectorsX6Top} aria-hidden="true">
                      <span />
                      <span />
                    </div>
                    <div className={styles.matrixRowTwo}>
                      <MatrixNode label="Direct" variant="direct" />
                      <MatrixNode label="Direct" variant="direct" />
                    </div>
                    <div className={styles.matrixConnectorsX6Bottom} aria-hidden="true">
                      <span />
                      <span />
                      <span />
                      <span />
                    </div>
                    <div className={styles.matrixRowFour}>
                      <MatrixNode label="Spillover" variant="spillover" />
                      <MatrixNode label="Spillover" variant="spillover" />
                      <MatrixNode label="Spillover" variant="spillover" />
                      <MatrixNode label="Spillover" variant="spillover" />
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </motion.section>

        <motion.section id="levels" className={styles.section} initial="hidden" whileInView="visible" viewport={{ once: true, amount: 0.2 }} variants={revealMotion}>
          <div className={styles.container}>
            <SectionHeading kicker={t("levels.kicker")} title={t("matrixOverview.title")} subtitle={t("levels.subtitle")} />
            <div className={styles.pricingGrid}>
              {pricingCards.map((card) => (
                <div key={card.level} className={`${styles.pricingCard} ${card.level === 9 ? styles.pricingCardFeatured : ""}`}>
                  {card.level === 9 ? <span className={styles.recommendedBadge}>Recommended</span> : null}
                  <span className={styles.pricingLevel}>{card.title}</span>
                  <strong className={styles.pricingValue}>{card.price}</strong>
                  <p className={styles.pricingDescription}>{card.description}</p>
                </div>
              ))}
            </div>
            <p className={styles.pricingNote}>{t("levels.note")}</p>
          </div>
        </motion.section>

        <motion.section id="world" className={styles.section} initial="hidden" whileInView="visible" viewport={{ once: true, amount: 0.2 }} variants={revealMotion}>
          <div className={styles.container}>
            <SectionHeading kicker={t("worldMap.kicker")} title={t("worldMap.title")} subtitle={t("worldMap.subtitle")} />
            <div className={styles.mapShell}>
              <div className={styles.mapFrame}>
                {mapState === "loading" ? <div className={styles.mapState}>{t("worldMap.loading")}</div> : null}
                {mapState === "error" ? <div className={styles.mapState}>{t("worldMap.error")}</div> : null}
                {mapState === "empty" ? <div className={styles.mapState}>{t("worldMap.empty")}</div> : null}
                {mapState === "ready" ? <WorldMap data={mapStats} /> : null}
              </div>
              <div className={styles.mapStatsColumn}>
                <div className={styles.mapStatCard}>
                  <span>{t("worldMap.stats.readers")}</span>
                  <strong>{mapTotals.uniqueVisitors.toLocaleString()}</strong>
                  <p>{t("worldMap.stats.readersNote")}</p>
                </div>
                <div className={styles.mapStatCard}>
                  <span>{t("worldMap.stats.countries")}</span>
                  <strong>{mapTotals.countries.toLocaleString()}</strong>
                  <p>{t("worldMap.stats.countriesNote")}</p>
                </div>
                <div className={styles.mapStatCard}>
                  <span>{t("worldMap.stats.leadingCountry")}</span>
                  <strong>{mapTotals.topCountryName}</strong>
                  <p>{`${mapTotals.topCountryVisitors.toLocaleString()} ${t("worldMap.stats.leadingCountryNote")}`}</p>
                </div>
              </div>
            </div>
          </div>
        </motion.section>

        <motion.section id="faq" className={styles.section} initial="hidden" whileInView="visible" viewport={{ once: true, amount: 0.16 }} variants={revealMotion}>
          <div className={styles.container}>
            <SectionHeading kicker={t("faq.kicker")} title={t("faq.title")} />
            <div className={styles.faqList}>
              {faqKeys.map((key) => (
                <FaqItem key={key} question={t(`faq.${key}.question`)} answer={t(`faq.${key}.answer`)} />
              ))}
            </div>
          </div>
          {/* FAQPage structured data — mirrors the Q&A pairs rendered above
              exactly, so it never drifts from what's actually on the page. */}
          <script
            type="application/ld+json"
            // eslint-disable-next-line react/no-danger
            dangerouslySetInnerHTML={{
              __html: JSON.stringify({
                "@context": "https://schema.org",
                "@type": "FAQPage",
                mainEntity: faqKeys.map((key) => ({
                  "@type": "Question",
                  name: t(`faq.${key}.question`),
                  acceptedAnswer: {
                    "@type": "Answer",
                    text: t(`faq.${key}.answer`),
                  },
                })),
              }).replace(/</g, "\\u003c"),
            }}
          />
        </motion.section>

        <motion.section id="cta" className={styles.section} initial="hidden" whileInView="visible" viewport={{ once: true, amount: 0.2 }} variants={revealMotion}>
          <div className={styles.container}>
            <div className={styles.ctaPanel}>
              <SectionHeading kicker={t("cta.kicker")} title={t("cta.title")} subtitle={t("cta.description")} />
              <div className={styles.ctaActions}>
                <MemoizedMobileWalletConnector
                  className={styles.heroWalletSlot}
                  buttonClassName={styles.heroWalletSkin}
                  desktopButtonLabel={t("activateLevel")}
                  mobileButtonLabel={t("activateLevel")}
                />
                <a href="https://t.me/ricomatrixdapp" target="_blank" rel="noreferrer" className={styles.secondaryCta}>
                  {t("joinTelegram")}
                </a>
              </div>
              <p className={styles.disclaimer}>{t("cta.disclaimer")}</p>
            </div>
          </div>
        </motion.section>
      </main>

      <footer className={styles.footer}>
        <div className={styles.container}>
          <div className={styles.footerGrid}>
            <div className={styles.footerBrand}>
              <div className={styles.footerLogoRow}>
                <img src="/logo.png" alt="Rico Matrix" className={styles.footerLogo} />
                <div>
                  <strong>Rico Matrix</strong>
                  <p>{t("support.help")}</p>
                </div>
              </div>
              <span className={styles.footerSupport}>{t("support.team")} {t("support.telegram")}</span>
            </div>

            <div className={styles.footerColumn}>
              <h3>{t("nav.ecosystem")}</h3>
              <div className={styles.footerLinks}>
                {navLinks.map((link) => (
                  <a key={link.id} href={`#${link.id}`}>{link.label}</a>
                ))}
              </div>
            </div>

            <div className={styles.footerColumn}>
              <h3>{t("footer.links.website")}</h3>
              <div className={styles.footerLinks}>
                {footerLinks.map((item) => (
                  <a key={item.label} href={item.href} target={item.href.startsWith("http") ? "_blank" : undefined} rel={item.href.startsWith("http") ? "noreferrer" : undefined}>
                    {item.label}
                  </a>
                ))}
              </div>
            </div>
          </div>

          <div className={styles.footerBar}>{t("footer.copyright", { year: new Date().getFullYear() })}</div>
        </div>
      </footer>
    </div>
  );
}
