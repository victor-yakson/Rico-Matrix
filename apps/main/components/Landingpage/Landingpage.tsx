"use client";
/* eslint-disable @next/next/no-img-element */

import { flagEmoji } from "@/lib/flag";
import React, { memo, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useInView, useReducedMotion } from "framer-motion";
import { useTranslations } from "next-intl";
import MobileWalletConnector from "../Common/MobileWalletConnector";
import { LanguageSwitcher } from "../Common/LanguageSwitcher";
import WorldMap, { type WorldMapCountryStat } from "../WorldMap";
import { useGlobalSales } from "../../hooks/useGlobalSales";
import { UptimeValue, useLaunchLabel } from "../Common/Uptime";
import styles from "./Landing.module.css";

const Wallet = memo(MobileWalletConnector);

const TELEGRAM = "https://t.me/ricomatrixdapp";
const TELEGRAM_ALERTS = "https://t.me/earnrico";
const WALKTHROUGH_ID = "ZhBtH28m3es";
const GUIDE_IDS = ["hx40ES2IyoE", "0z-COgK37ak", "ODy9463TFjw"] as const;
const POPULAR_PACKAGE = 9;

// Per-track price of package n: $2.50, doubling each level up to $5,120.
const packagePrice = (n: number) => 2.5 * 2 ** (n - 1);
const usd = (n: number, digits = n < 10 && n % 1 ? 2 : 0) =>
  `$${n.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
const shortAddr = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;

type ActivityItem = {
  kind: "register" | "purchase";
  address: string;
  track?: number;
  fromPackage?: number;
  toPackage?: number;
  usd: string;
  timestamp: number;
  tx: string;
};

const reveal = {
  hidden: { opacity: 0, y: 28 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.7, ease: [0.22, 1, 0.36, 1] as const } },
};

function Reveal({ children, className, delay = 0 }: { children: React.ReactNode; className?: string; delay?: number }) {
  return (
    <motion.div
      className={className}
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, amount: 0.2 }}
      variants={reveal}
      transition={{ delay }}
    >
      {children}
    </motion.div>
  );
}

function SectionHead({ kicker, title, subtitle, align = "center" }: { kicker: string; title: string; subtitle?: string; align?: "center" | "left" }) {
  return (
    <Reveal className={`${styles.sectionHead} ${align === "left" ? styles.sectionHeadLeft : ""}`}>
      <span className={styles.kicker}>{kicker}</span>
      <h2 className={styles.h2}>{title}</h2>
      {subtitle ? <p className={styles.lead}>{subtitle}</p> : null}
    </Reveal>
  );
}

// Counts from 0 to `value` the first time it scrolls into view, then follows later changes smoothly.
function CountUp({ value, format }: { value: number | null; format: (n: number) => string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.6 });
  const reduce = useReducedMotion();
  const [shown, setShown] = useState(0);
  const last = useRef(0);

  useEffect(() => {
    if (value === null || !inView) return;
    const from = last.current;
    last.current = value;
    if (reduce || from === value) {
      setShown(value);
      return;
    }
    let frame = 0;
    const start = performance.now();
    const duration = from === 0 ? 1600 : 900;
    const tick = (now: number) => {
      const p = Math.min((now - start) / duration, 1);
      setShown(from + (value - from) * (1 - Math.pow(1 - p, 3)));
      if (p < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, inView, reduce]);

  return <span ref={ref}>{value === null ? "—" : format(shown)}</span>;
}

function Icon({ name }: { name: "referral" | "tracks" | "royalty" | "coin" | "skills" | "wallet" | "spark" | "rocket" | "check" | "play" | "arrow" | "plus" }) {
  const p: React.SVGProps<SVGSVGElement> = { width: 22, height: 22, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.6, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true };
  switch (name) {
    case "referral":
      return (<svg {...p}><circle cx="12" cy="5" r="2.5" /><circle cx="5" cy="18" r="2.5" /><circle cx="19" cy="18" r="2.5" /><path d="M12 7.5v4M12 11.5 6.5 16M12 11.5l5.5 4.5" /></svg>);
    case "tracks":
      return (<svg {...p}><rect x="3" y="4" width="7" height="7" rx="1.5" /><rect x="14" y="4" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></svg>);
    case "royalty":
      return (<svg {...p}><path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 10H5L3 8z" /></svg>);
    case "coin":
      return (<svg {...p}><circle cx="12" cy="12" r="8.5" /><path d="M9 9.5h4.5a2 2 0 0 1 0 4H9V8m0 8v-2.5m2-6V7m0 10v-1.5" /></svg>);
    case "skills":
      return (<svg {...p}><path d="M4 6.5 12 3l8 3.5-8 3.5L4 6.5Z" /><path d="M7 9v5.5c0 1.7 2.2 3.5 5 3.5s5-1.8 5-3.5V9" /></svg>);
    case "wallet":
      return (<svg {...p}><path d="M4 7a2 2 0 0 1 2-2h11v4" /><rect x="3" y="8" width="18" height="12" rx="2" /><circle cx="16.5" cy="14" r="1.2" /></svg>);
    case "spark":
      return (<svg {...p}><path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6" /></svg>);
    case "rocket":
      return (<svg {...p}><path d="M5 19l3-1 8-8a3 3 0 0 0-4-4L4 14l-1 3 2 2z" /><path d="M14 4c3-1 6 0 6 0s1 3 0 6" /></svg>);
    case "check":
      return (<svg {...p} width={16} height={16}><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>);
    case "play":
      return (<svg {...p} fill="currentColor" stroke="none"><path d="M8 5v14l11-7z" /></svg>);
    case "arrow":
      return (<svg {...p} width={18} height={18}><path d="M5 12h14M13 6l6 6-6 6" /></svg>);
    case "plus":
      return (<svg {...p} width={18} height={18}><path d="M12 5v14M5 12h14" /></svg>);
  }
}

function useActivity() {
  const [data, setData] = useState<{ members: number | null; items: ActivityItem[] }>({ members: null, items: [] });
  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const res = await fetch("/api/activity", { cache: "no-store" });
        if (!res.ok) return;
        const json = (await res.json()) as { members: number; items: ActivityItem[] };
        if (alive) setData({ members: json.members, items: json.items ?? [] });
      } catch {
        // keep the last good snapshot
      }
    };
    void load();
    const id = setInterval(load, 20_000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);
  return data;
}

function useNow(intervalMs = 30_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

function ActivityCard({ items, salesUSD }: { items: ActivityItem[]; salesUSD: number | null }) {
  const t = useTranslations("Landing.activity");
  const ts = useTranslations("GlobalSales");
  const tu = useTranslations("Uptime");
  const now = useNow();
  const ago = (sec: number) => {
    const s = Math.max(0, Math.floor(now / 1000 - sec));
    if (s < 60) return t("justNow");
    if (s < 3600) return t("minutes", { n: Math.floor(s / 60) });
    if (s < 86400) return t("hours", { n: Math.floor(s / 3600) });
    return t("days", { n: Math.floor(s / 86400) });
  };

  return (
    <div className={styles.activityCard}>
      <div className={styles.activityTop}>
        <span className={styles.liveDot} aria-hidden="true" />
        <span className={styles.activityKicker}>{ts("kicker")}</span>
      </div>
      <div className={styles.activitySales}>
        <CountUp value={salesUSD} format={(n) => usd(n, 0)} />
      </div>
      <p className={styles.activitySalesLabel}>{ts("label")}</p>
      <p className={styles.activityUptime}>
        <b>{tu("title")}</b>
        <UptimeValue />
      </p>

      <div className={styles.activityDivider} />
      <p className={styles.activityTitle}>{t("title")}</p>
      <ul className={styles.feed}>
        <AnimatePresence initial={false}>
          {items.slice(0, 5).map((item) => (
            <motion.li
              key={item.tx + item.kind + (item.fromPackage ?? 0) + (item.track ?? 0)}
              layout
              initial={{ opacity: 0, y: -12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.4 }}
              className={styles.feedItem}
            >
              <span className={`${styles.feedBadge} ${item.kind === "register" ? styles.feedBadgeNew : ""}`}>
                {item.kind === "register" ? "NEW" : item.track === 2 ? "X6" : "X3"}
              </span>
              <span className={styles.feedText}>
                <a href={`https://bscscan.com/tx/${item.tx}`} target="_blank" rel="noreferrer" className={styles.feedAddr} title={t("view")}>
                  {shortAddr(item.address)}
                </a>{" "}
                {item.kind === "register"
                  ? t("joined")
                  : item.fromPackage === item.toPackage
                    ? t("bought", { from: item.fromPackage ?? 1 })
                    : t("boughtRange", { from: item.fromPackage ?? 1, to: item.toPackage ?? 1 })}
              </span>
              <span className={styles.feedMeta}>
                <strong>{usd(Number(item.usd))}</strong>
                <em>{ago(item.timestamp)}</em>
              </span>
            </motion.li>
          ))}
        </AnimatePresence>
        {items.length === 0 ? <li className={styles.feedEmpty}>{t("empty")}</li> : null}
      </ul>
    </div>
  );
}

function TelegramIcon({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M21.4 4.2 2.9 11.3c-1.3.5-1.3 1.2-.2 1.6l4.7 1.5 1.8 5.6c.2.6.1.9.8.9.5 0 .7-.2 1-.5l2.3-2.2 4.7 3.5c.9.5 1.5.2 1.7-.8l3.1-14.6c.3-1.3-.5-1.9-1.4-1.5ZM8.3 14.1l9.9-6.3c.5-.3.9-.1.5.2l-8.5 7.7-.3 3.6-1.6-5.2Z" />
    </svg>
  );
}

function CommunityCard() {
  const t = useTranslations("Landing.community");
  const [counts, setCounts] = useState<{ group: number | null; channel: number | null }>({ group: null, channel: null });
  useEffect(() => {
    fetch("/api/community")
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => json && setCounts(json))
      .catch(() => undefined);
  }, []);
  const fmt = (n: number) => n.toLocaleString("en-US");

  return (
    <Reveal className={styles.community}>
      <div className={styles.communityGlow} aria-hidden="true" />
      <span className={styles.communityIcon}>
        <TelegramIcon size={26} />
      </span>
      <div className={styles.communityText}>
        <span className={styles.kicker}>{t("kicker")}</span>
        <h2 className={styles.communityTitle}>{counts.group ? t("titleCount", { count: fmt(counts.group) }) : t("title")}</h2>
        <p>{t("body")}</p>
      </div>
      <div className={styles.communityActions}>
        <a href={TELEGRAM} target="_blank" rel="noreferrer" className={styles.btnTelegram}>
          <TelegramIcon size={18} />
          {t("join")}
        </a>
        <a href={TELEGRAM_ALERTS} target="_blank" rel="noreferrer" className={styles.btnGhost}>
          {t("alerts")}
          {counts.channel ? <span className={styles.communityCount}>{t("alertsCount", { count: fmt(counts.channel) })}</span> : null}
        </a>
      </div>
    </Reveal>
  );
}

function PackagePicker() {
  const t = useTranslations("Landing.packages");
  const [selected, setSelected] = useState(POPULAR_PACKAGE);
  const price = packagePrice(selected);
  const toReach = 5 * (2 ** selected - 1);

  return (
    <div className={styles.picker}>
      <div className={styles.pickerRail} role="tablist" aria-label={t("kicker")}>
        {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => (
          <button
            key={n}
            type="button"
            role="tab"
            aria-selected={selected === n}
            className={`${styles.pickerStep} ${selected === n ? styles.pickerStepActive : ""} ${n <= selected ? styles.pickerStepFilled : ""}`}
            onClick={() => setSelected(n)}
          >
            <span className={styles.pickerBar} style={{ height: `${18 + n * 6.5}%` }} />
            <span className={styles.pickerNum}>{n}</span>
          </button>
        ))}
      </div>

      <div className={styles.pickerDetail}>
        <div className={styles.pickerHead}>
          <span className={styles.pickerName}>{t("package", { n: selected })}</span>
          {selected === POPULAR_PACKAGE ? <span className={styles.popular}>{t("popular")}</span> : null}
        </div>
        <AnimatePresence mode="wait">
          <motion.div key={selected} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.25 }}>
            <div className={styles.pickerPrice}>
              {usd(price)}
              <span>{t("perTrack")}</span>
            </div>
            <dl className={styles.pickerFacts}>
              <div>
                <dt>{t("bothTracks")}</dt>
                <dd>{usd(price * 2)}</dd>
              </div>
              <div>
                <dt>{t("toReach", { n: selected })}</dt>
                <dd>{usd(toReach)}</dd>
              </div>
            </dl>
          </motion.div>
        </AnimatePresence>
        <p className={styles.pickerNote}>{t("note")}</p>
        <Wallet className={styles.btnSlot} buttonClassName={styles.btnPrimarySkin} desktopButtonLabel={t("cta")} mobileButtonLabel={t("cta")} />
      </div>
    </div>
  );
}

function VideoFeature({ title, poster }: { title: string; poster: string }) {
  const [playing, setPlaying] = useState(false);
  return (
    <div className={styles.videoFrame}>
      {playing ? (
        <iframe
          src={`https://www.youtube.com/embed/${WALKTHROUGH_ID}?autoplay=1&rel=0`}
          title={title}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          referrerPolicy="strict-origin-when-cross-origin"
          allowFullScreen
        />
      ) : (
        <button type="button" className={styles.videoPoster} onClick={() => setPlaying(true)} aria-label={title}>
          <span className={styles.posterGlow} aria-hidden="true" />
          <img src="/card/logo-wordmark.png" alt="" className={styles.posterLogo} />
          <span className={styles.playButton}>
            <Icon name="play" />
          </span>
          <span className={styles.posterCaption}>{poster}</span>
        </button>
      )}
    </div>
  );
}

function FaqItem({ q, a }: { q: string; a: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={`${styles.faqItem} ${open ? styles.faqItemOpen : ""}`}>
      <button type="button" className={styles.faqQ} onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <span>{q}</span>
        <span className={styles.faqIcon}>
          <Icon name="plus" />
        </span>
      </button>
      <div className={styles.faqA}>
        <div>
          <p>{a}</p>
        </div>
      </div>
    </div>
  );
}

type MapState = { status: "loading" | "ready" | "error"; data: WorldMapCountryStat[]; visitors: number; countries: number; leading: string; leadingCode: string };

function useCommunity(): MapState {
  const [state, setState] = useState<MapState>({ status: "loading", data: [], visitors: 0, countries: 0, leading: "—", leadingCode: "" });
  useEffect(() => {
    (async () => {
      try {
        const res = await fetch("/api/stats", { cache: "no-store" });
        const json = await res.json();
        const data: WorldMapCountryStat[] = json?.data ?? [];
        const totals = json?.totals ?? {};
        setState({
          status: res.ok && data.length ? "ready" : "error",
          data,
          visitors: Number(totals.unique_visitors ?? 0),
          countries: Number(totals.countries ?? data.length),
          leading: totals.top_country_name || data[0]?.country_name || "—",
          leadingCode: totals.top_country_code || data[0]?.country_code || "",
        });
      } catch {
        setState((s) => ({ ...s, status: "error" }));
      }
    })();
  }, []);
  return state;
}

export default function RicoMatrixLandingPage() {
  const t = useTranslations("Landing");
  const reduce = useReducedMotion();
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [showMobileCta, setShowMobileCta] = useState(false);
  const accentWords = t.raw("hero.accentWords") as string[];
  // Hero accent alternates "Learn" → "Earn".
  const [wordIndex, setWordIndex] = useState(0);
  const { totalUSD } = useGlobalSales();
  const activity = useActivity();
  const launchLabel = useLaunchLabel();
  const community = useCommunity();

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 12);
      setShowMobileCta(window.scrollY > window.innerHeight * 0.9);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (reduce) return;
    const id = setInterval(() => setWordIndex((i) => (i + 1) % accentWords.length), 2400);
    return () => clearInterval(id);
  }, [reduce, accentWords.length]);

  const nav = useMemo(
    () => [
      { id: "how", label: t("nav.how") },
      { id: "earn", label: t("nav.earn") },
      { id: "packages", label: t("nav.packages") },
      { id: "learn", label: t("nav.learn") },
      { id: "faq", label: t("nav.faq") },
    ],
    [t],
  );
  const trust = t.raw("hero.trust") as string[];
  const steps = t.raw("how.steps") as { title: string; body: string }[];
  const guides = t.raw("learn.videos") as { title: string; body: string }[];
  const faqs = t.raw("faq.items") as { q: string; a: string }[];
  const stepIcons = ["wallet", "spark", "rocket"] as const;

  const fadeUp = (i: number) => ({
    initial: { opacity: 0, y: 24 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: reduce ? 0 : 0.7, delay: reduce ? 0 : 0.1 + i * 0.1, ease: [0.22, 1, 0.36, 1] as const },
  });

  return (
    <div className={styles.page} id="top">
      {/* Header */}
      <header className={`${styles.header} ${scrolled ? styles.headerScrolled : ""}`}>
        <div className={styles.headerInner}>
          <a href="#top" className={styles.brand} aria-label="RicoMatrix">
            <img src="/card/logo-wordmark.png" alt="RicoMatrix" />
          </a>
          <nav className={styles.nav} aria-label="Primary">
            {nav.map((l) => (
              <a key={l.id} href={`#${l.id}`}>
                {l.label}
              </a>
            ))}
          </nav>
          <div className={styles.headerActions}>
            <div className={styles.lang}>
              <LanguageSwitcher />
            </div>
            <Wallet variant="compact" className={styles.btnSlot} buttonClassName={styles.btnHeaderSkin} desktopButtonLabel={t("connect")} mobileButtonLabel={t("connect")} />
            <button type="button" className={styles.menuBtn} onClick={() => setMenuOpen(true)} aria-label={t("nav.menu")} aria-expanded={menuOpen}>
              <span />
              <span />
            </button>
          </div>
        </div>
      </header>

      <AnimatePresence>
        {menuOpen ? (
          <motion.div className={styles.drawer} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div className={styles.drawerTop}>
              <img src="/card/logo-wordmark.png" alt="RicoMatrix" className={styles.drawerLogo} />
              <button type="button" className={styles.drawerClose} onClick={() => setMenuOpen(false)} aria-label={t("nav.close")}>
                ×
              </button>
            </div>
            <nav className={styles.drawerNav}>
              {nav.map((l, i) => (
                <motion.a
                  key={l.id}
                  href={`#${l.id}`}
                  onClick={() => setMenuOpen(false)}
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.05 * i }}
                >
                  {l.label}
                  <Icon name="arrow" />
                </motion.a>
              ))}
            </nav>
            <div className={styles.drawerFoot}>
              <LanguageSwitcher />
              <Wallet className={styles.btnSlot} buttonClassName={styles.btnPrimarySkin} desktopButtonLabel={t("connect")} mobileButtonLabel={t("connect")} />
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <main>
        {/* Hero */}
        <section className={styles.hero}>
          <div className={styles.heroGlow} aria-hidden="true" />
          <div className={styles.heroGrid} aria-hidden="true" />
          <div className={`${styles.container} ${styles.heroInner}`}>
            <div className={styles.heroCopy}>
              <motion.span {...fadeUp(0)} className={styles.eyebrow}>
                <span className={styles.liveDot} aria-hidden="true" />
                {t("hero.eyebrow")}
              </motion.span>
              <motion.h1 {...fadeUp(1)} className={styles.h1}>
                {t("hero.title")}
                <span className={styles.h1Accent}>
                  <span className="sr-only">{t("hero.titleAccent")}</span>
                  <span aria-hidden="true">
                    <span className={styles.wordSlot}>
                      {/* Reserves the longest word's width so "on-chain." never shifts */}
                      <span className={styles.wordSizer}>{accentWords.reduce((a, b) => (b.length > a.length ? b : a), "")}</span>
                    <AnimatePresence mode="wait" initial={false}>
                      <motion.span
                        key={accentWords[wordIndex]}
                        className={styles.h1AccentWord}
                        initial={{ opacity: 0, y: "0.45em", filter: "blur(6px)" }}
                        animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                        exit={{ opacity: 0, y: "-0.45em", filter: "blur(6px)" }}
                        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                      >
                        {accentWords[wordIndex]}
                      </motion.span>
                    </AnimatePresence>
                    </span>{" "}
                    {t("hero.accentRest")}
                  </span>
                </span>
              </motion.h1>
              <motion.p {...fadeUp(2)} className={styles.heroLead}>
                {t("hero.subtitle")}
              </motion.p>
              <motion.div {...fadeUp(3)} className={styles.heroCtas}>
                <Wallet className={styles.btnSlot} buttonClassName={styles.btnPrimarySkin} desktopButtonLabel={t("hero.primary")} mobileButtonLabel={t("hero.primary")} />
                <a href="#how" className={styles.btnGhost}>
                  {t("hero.secondary")}
                  <Icon name="arrow" />
                </a>
              </motion.div>
              <motion.ul {...fadeUp(4)} className={styles.trust}>
                {trust.map((item) => (
                  <li key={item}>
                    <Icon name="check" />
                    {item}
                  </li>
                ))}
              </motion.ul>
            </div>

            <motion.div
              className={styles.heroVisual}
              initial={{ opacity: 0, y: 30, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: reduce ? 0 : 0.9, delay: reduce ? 0 : 0.3, ease: [0.22, 1, 0.36, 1] }}
            >
              <ActivityCard items={activity.items} salesUSD={totalUSD} />
            </motion.div>
          </div>
        </section>

        {/* Community: right after the hero, so visitors find the group early */}
        <section className={styles.communitySection}>
          <div className={styles.container}>
            <CommunityCard />
          </div>
        </section>

        {/* Stats band */}
        <section className={styles.statsBand}>
          <div className={`${styles.container} ${styles.statsGrid}`}>
            <div className={styles.stat}>
              <strong>
                <CountUp value={activity.members} format={(n) => Math.round(n).toLocaleString("en-US")} />
              </strong>
              <span>{t("stats.members")}</span>
            </div>
            <div className={styles.stat}>
              <strong>
                <CountUp value={community.countries || null} format={(n) => Math.round(n).toLocaleString("en-US")} />
              </strong>
              <span>{t("stats.countries")}</span>
            </div>
            <div className={styles.stat}>
              <strong>
                <UptimeValue />
              </strong>
              <span>{launchLabel}</span>
            </div>
            <div className={styles.stat}>
              <strong>100%</strong>
              <span>{t("stats.contract")}</span>
            </div>
          </div>
        </section>

        {/* How it works */}
        <section id="how" className={styles.section}>
          <div className={styles.container}>
            <SectionHead kicker={t("how.kicker")} title={t("how.title")} subtitle={t("how.subtitle")} />
            <div className={styles.steps}>
              {steps.map((step, i) => (
                <Reveal key={step.title} className={styles.step} delay={i * 0.08}>
                  <div className={styles.stepTop}>
                    <span className={styles.stepIcon}>
                      <Icon name={stepIcons[i]} />
                    </span>
                    <span className={styles.stepNum}>0{i + 1}</span>
                  </div>
                  <h3>{step.title}</h3>
                  <p>{step.body}</p>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* Ways to earn */}
        <section id="earn" className={styles.section}>
          <div className={styles.container}>
            <SectionHead kicker={t("earn.kicker")} title={t("earn.title")} subtitle={t("earn.subtitle")} />
            <div className={styles.bento}>
              <Reveal className={`${styles.tile} ${styles.tileWide}`}>
                <span className={styles.tileTag}>
                  <Icon name="referral" />
                  {t("earn.referral.tag")}
                </span>
                <h3>{t("earn.referral.title")}</h3>
                <p>{t("earn.referral.body")}</p>
                <div className={styles.levels} aria-hidden="true">
                  {[50, 4, 2, 1, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5].map((pct, i) => (
                    <div key={i} className={styles.level}>
                      <span className={styles.levelBar} style={{ height: `${Math.max(6, (pct / 50) * 100)}%` }} />
                      <span className={styles.levelLabel}>L{i + 1}</span>
                    </div>
                  ))}
                </div>
                <div className={styles.levelLegend}>
                  <span>
                    <b>50%</b> {t("earn.referral.first")}
                  </span>
                  <span>
                    <b>11%</b> {t("earn.referral.rest")}
                  </span>
                </div>
              </Reveal>

              <Reveal className={styles.tile} delay={0.06}>
                <span className={styles.tileTag}>
                  <Icon name="tracks" />
                  {t("earn.installations.tag")}
                </span>
                <h3>{t("earn.installations.title")}</h3>
                <p>{t("earn.installations.body")}</p>
                <div className={styles.matrixMini} aria-hidden="true">
                  <div className={styles.matrixCol}>
                    <span className={styles.node} />
                    <div className={styles.nodeRow}>
                      <span className={styles.nodeSm} />
                      <span className={styles.nodeSm} />
                      <span className={styles.nodeSm} />
                    </div>
                    <em>X3</em>
                  </div>
                  <div className={styles.matrixCol}>
                    <span className={styles.node} />
                    <div className={styles.nodeRow}>
                      <span className={styles.nodeSm} />
                      <span className={styles.nodeSm} />
                    </div>
                    <div className={styles.nodeRow}>
                      <span className={styles.nodeXs} />
                      <span className={styles.nodeXs} />
                      <span className={styles.nodeXs} />
                      <span className={styles.nodeXs} />
                    </div>
                    <em>X6</em>
                  </div>
                </div>
              </Reveal>

              <Reveal className={styles.tile} delay={0.04}>
                <span className={styles.tileTag}>
                  <Icon name="royalty" />
                  {t("earn.royalty.tag")}
                </span>
                <h3>{t("earn.royalty.title")}</h3>
                <p>{t("earn.royalty.body")}</p>
              </Reveal>

              <Reveal className={`${styles.tile} ${styles.tileCoin}`} delay={0.08}>
                <span className={styles.tileTag}>
                  <Icon name="coin" />
                  {t("earn.rico.tag")}
                </span>
                <h3>{t("earn.rico.title")}</h3>
                <p>{t("earn.rico.body")}</p>
                <img src="/ricocoin.png" alt="" className={styles.coinArt} loading="lazy" />
              </Reveal>

              <Reveal className={styles.tile} delay={0.12}>
                <span className={styles.tileTag}>
                  <Icon name="skills" />
                  {t("earn.skills.tag")}
                </span>
                <h3>{t("earn.skills.title")}</h3>
                <p>{t("earn.skills.body")}</p>
              </Reveal>
            </div>
          </div>
        </section>

        {/* Packages */}
        <section id="packages" className={styles.section}>
          <div className={styles.container}>
            <SectionHead kicker={t("packages.kicker")} title={t("packages.title")} subtitle={t("packages.subtitle")} />
            <Reveal>
              <PackagePicker />
            </Reveal>
          </div>
        </section>

        {/* Learn */}
        <section id="learn" className={styles.section}>
          <div className={styles.container}>
            <SectionHead kicker={t("learn.kicker")} title={t("learn.title")} subtitle={t("learn.subtitle")} />
            <div className={styles.learn}>
              <Reveal className={styles.learnMain}>
                <VideoFeature title={t("learn.title")} poster={t("learn.poster")} />
              </Reveal>
              <div className={styles.guides}>
                {guides.map((g, i) => (
                  <Reveal key={g.title} delay={i * 0.06}>
                    <a href={`https://youtube.com/shorts/${GUIDE_IDS[i]}`} target="_blank" rel="noreferrer" className={styles.guide}>
                      <span className={styles.guideThumb}>
                        <img src={`https://img.youtube.com/vi/${GUIDE_IDS[i]}/hqdefault.jpg`} alt="" loading="lazy" />
                        <span className={styles.guidePlay}>
                          <Icon name="play" />
                        </span>
                      </span>
                      <span className={styles.guideText}>
                        <strong>{g.title}</strong>
                        <span>{g.body}</span>
                        <em>{t("learn.watch")}</em>
                      </span>
                    </a>
                  </Reveal>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Community */}
        <section className={styles.section}>
          <div className={styles.container}>
            <SectionHead kicker={t("world.kicker")} title={t("world.title")} subtitle={t("world.subtitle")} />
            <Reveal className={styles.world}>
              <div className={styles.worldMap}>
                {community.status === "ready" ? (
                  <WorldMap data={community.data} />
                ) : (
                  <p className={styles.worldState}>{community.status === "loading" ? t("world.loading") : t("world.unavailable")}</p>
                )}
              </div>
              <div className={styles.worldStats}>
                <div>
                  <span>{t("world.visitors")}</span>
                  <strong>
                    <CountUp value={community.visitors || null} format={(n) => Math.round(n).toLocaleString("en-US")} />
                  </strong>
                </div>
                <div>
                  <span>{t("world.countries")}</span>
                  <strong>
                    <CountUp value={community.countries || null} format={(n) => Math.round(n).toLocaleString("en-US")} />
                  </strong>
                </div>
                <div>
                  <span>{t("world.leading")}</span>
                  <strong className={styles.worldLeading}>{flagEmoji(community.leadingCode) ? `${flagEmoji(community.leadingCode)} ` : ""}{community.leading}</strong>
                </div>
              </div>
            </Reveal>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className={styles.section}>
          <div className={`${styles.container} ${styles.faqLayout}`}>
            <div className={styles.faqAside}>
              <SectionHead kicker={t("faq.kicker")} title={t("faq.title")} align="left" />
              <Reveal className={styles.helpCard}>
                <strong>{t("faq.helpTitle")}</strong>
                <p>{t("faq.helpBody")}</p>
                <a href={TELEGRAM} target="_blank" rel="noreferrer" className={styles.btnGhost}>
                  {t("faq.helpCta")}
                  <Icon name="arrow" />
                </a>
              </Reveal>
            </div>
            <Reveal className={styles.faqList}>
              {faqs.map((f) => (
                <FaqItem key={f.q} q={f.q} a={f.a} />
              ))}
            </Reveal>
          </div>
          <script
            type="application/ld+json"
            // eslint-disable-next-line react/no-danger
            dangerouslySetInnerHTML={{
              __html: JSON.stringify({
                "@context": "https://schema.org",
                "@type": "FAQPage",
                mainEntity: faqs.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
              }).replace(/</g, "\\u003c"),
            }}
          />
        </section>

        {/* Final CTA */}
        <section className={styles.section}>
          <div className={styles.container}>
            <Reveal className={styles.cta}>
              <div className={styles.ctaGlow} aria-hidden="true" />
              <h2 className={styles.h2}>{t("cta.title")}</h2>
              <p className={styles.lead}>{t("cta.body")}</p>
              <div className={styles.ctaActions}>
                <Wallet className={styles.btnSlot} buttonClassName={styles.btnPrimarySkin} desktopButtonLabel={t("hero.primary")} mobileButtonLabel={t("hero.primary")} />
                <a href={TELEGRAM} target="_blank" rel="noreferrer" className={styles.btnGhost}>
                  {t("cta.secondary")}
                </a>
              </div>
              <p className={styles.disclaimer}>{t("cta.disclaimer")}</p>
            </Reveal>
          </div>
        </section>
      </main>

      <footer className={styles.footer}>
        <div className={`${styles.container} ${styles.footerGrid}`}>
          <div className={styles.footerBrand}>
            <img src="/card/logo-wordmark.png" alt="RicoMatrix" />
            <p>{t("footer.tagline")}</p>
          </div>
          <div className={styles.footerCol}>
            <h4>{t("footer.product")}</h4>
            {nav.slice(0, 4).map((l) => (
              <a key={l.id} href={`#${l.id}`}>
                {l.label}
              </a>
            ))}
          </div>
          <div className={styles.footerCol}>
            <h4>{t("footer.community")}</h4>
            <a href={TELEGRAM} target="_blank" rel="noreferrer">Telegram</a>
            <a href="https://x.com/rmdapp" target="_blank" rel="noreferrer">X (Twitter)</a>
            <a href="https://www.youtube.com/@ricomatrix" target="_blank" rel="noreferrer">YouTube</a>
          </div>
          <div className={styles.footerCol}>
            <h4>{t("footer.resources")}</h4>
            <a href="https://rico-token.gitbook.io/rico" target="_blank" rel="noreferrer">{t("footer.whitepaper")}</a>
            <a href="/proof">{t("footer.proof")}</a>
            <a href="mailto:info@ricomatrix.com">{t("footer.email")}</a>
          </div>
        </div>
        <div className={`${styles.container} ${styles.footerBar}`}>{t("footer.rights", { year: new Date().getFullYear() })}</div>
      </footer>

      {/* Mobile sticky CTA */}
      <AnimatePresence>
        {showMobileCta ? (
          <motion.div className={styles.mobileCta} initial={{ y: 100 }} animate={{ y: 0 }} exit={{ y: 100 }} transition={{ type: "spring", damping: 26, stiffness: 260 }}>
            <Wallet className={styles.btnSlot} buttonClassName={styles.btnPrimarySkin} desktopButtonLabel={t("mobileCta")} mobileButtonLabel={t("mobileCta")} />
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
