"use client";

import { useAccount } from "wagmi";
import { useQuantuMatrix } from "../hooks/useQuantuMatrix";
import { Header } from "../components/Navigation/AppHeader";
import ProfileInfo from "../components/Dashboard/ProfileInfo";
import { ReferralSection } from "../components/Profile/ReferralSection";
import { ProfileStats } from "../components/Dashboard/ProfileStats";
import { RegistrationSection } from "../components/Dashboard/RegistrationSection";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { formatUnits } from "viem";
import Leaderboards from "@/components/Dashboard/Leaderboards";
import { useTranslations } from "next-intl";
import { Stats } from "../components/Dashboard/Stats";
import RicoMatrixLandingPage from "@/components/Landingpage/Landingpage";
import { GlobalPanel } from "@/components/Dashboard/GlobalPanel";
import { GlobalSalesTicker } from "@/components/Common/GlobalSalesTicker";
import { MobileDashboard } from "@/components/Dashboard/MobileDashboard";
import { PromoBanner } from "@/components/Promo/RicoPromo";
import { FestivalAnnouncement } from "@/components/Promo/FestivalAnnouncement";
import SiteFooter from "@/components/Layout/SiteFooter";
import { isRicoQuantEngineLive } from "@/lib/launchSchedule";
import { motion } from "framer-motion";

const formatUnitsSafe = (value: unknown, decimals = 18): string => {
  try {
    if (value === null || value === undefined || value === "") return "0";
    return formatUnits(BigInt(String(value)), decimals);
  } catch {
    return "0";
  }
};

export default function Dashboard() {
  const t = useTranslations("Dashboard.page");

  const { address, isConnected } = useAccount();
  const {
    userData,
    globalStats,
    globalSummary,
    globalRicoFarming,
    totalReaders,
    topEarners,
    topReferrers,
    rewardTokenAddress,
    usdtBalance,
    usdtAllowance,
    joinCost,
    loading,
    dataRefreshing,
    approveUsdt,
    joinLibrary,
    buyChapter,
    claimRoyalty,
    claimRico,
    fetchTrack1Matrix,
    fetchTrack2Matrix,
    refetchUserData,
    refetchAllData,
    refetchGlobalStats,
    refetchGlobalSummary,
    refetchGlobalRicoFarming,
    activeChain,
    isHubChain,
    dataScopeLabel,
  } = useQuantuMatrix();
  const [isClaimingRico, setIsClaimingRico] = useState(false);
  const [isClaimingRoyalty, setIsClaimingRoyalty] = useState(false);
  const [blockedChapters, setBlockedChapters] = useState<
    Array<{ track: "X3" | "X6"; chapter: number }>
  >([]);
  const [featureCarouselIndex, setFeatureCarouselIndex] = useState(0);
  const [currentTime, setCurrentTime] = useState(() => Date.now());
  const searchParams = useSearchParams();
  const urlReferral = searchParams.get("ref");

  const isQuantEngineLive = useMemo(
    () => isRicoQuantEngineLive(currentTime),
    [currentTime],
  );

  const upcomingFeatures = useMemo(
    () => [
      {
        icon: "📈",
        title: t("header.featureCarousel.items.0.title"),
        status: t("header.featureCarousel.items.0.status"),
        href: "https://app.ricomatrix.com",
        domainLabel: "app.ricomatrix.com",
        tone:
          "border-yellow-400/20 bg-[radial-gradient(circle_at_30%_30%,rgba(250,204,21,0.22),rgba(250,204,21,0.08))] text-yellow-100 shadow-[0_0_24px_rgba(234,179,8,0.16)]",
      },
      {
        icon: "⚙️",
        title: t("header.featureCarousel.items.1.title"),
        status: isQuantEngineLive
          ? t("header.featureCarousel.items.1.liveStatus")
          : t("header.featureCarousel.items.1.status"),
        href: "https://app.ricomatrix.com",
        domainLabel: "app.ricomatrix.com",
        tone:
          "border-cyan-400/20 bg-[radial-gradient(circle_at_30%_30%,rgba(34,211,238,0.2),rgba(34,211,238,0.06))] text-cyan-100 shadow-[0_0_24px_rgba(34,211,238,0.14)]",
      },
      {
        icon: "🧠",
        title: t("header.featureCarousel.items.2.title"),
        status: t("header.featureCarousel.items.2.status"),
        href: "https://app.ricomatrix.com",
        domainLabel: "app.ricomatrix.com",
        tone:
          "border-amber-300/20 bg-[radial-gradient(circle_at_30%_30%,rgba(251,191,36,0.22),rgba(251,191,36,0.07))] text-amber-50 shadow-[0_0_24px_rgba(251,191,36,0.14)]",
      },
      {
        icon: "⚡",
        title: t("header.featureCarousel.items.3.title"),
        status: t("header.featureCarousel.items.3.status"),
        href: "https://app.ricomatrix.com",
        domainLabel: "app.ricomatrix.com",
        tone:
          "border-sky-400/20 bg-[radial-gradient(circle_at_30%_30%,rgba(56,189,248,0.2),rgba(56,189,248,0.06))] text-sky-100 shadow-[0_0_24px_rgba(56,189,248,0.14)]",
      },
    ],
    [isQuantEngineLive, t],
  );

  const activeFeature = upcomingFeatures[featureCarouselIndex];

  // Check user status to determine what to show
  const getDashboardState = () => {
    if (!isConnected) return "landing";

    // Every pre-v2.2 account is seeded onto the new hub by the migration, so a wallet
    // without a license is simply a new user.
    return userData?.exists ? "dashboard" : "register";
  };

  const dashboardState = getDashboardState();

  // Log for debugging

  const handleRegistrationComplete = () => {
    refetchUserData();
    refetchAllData();
  };

  useEffect(() => {
    const loadBlockedChapters = async () => {
      if (dashboardState !== "dashboard" || !address || !userData?.exists) {
        setBlockedChapters([]);
        return;
      }

      try {
        const checks: Array<
          Promise<{ track: "X3" | "X6"; chapter: number; blocked: boolean }>
        > = [];

        if (userData.track1Unlocked > 0) {
          checks.push(
            fetchTrack1Matrix(address, userData.track1Unlocked).then(
              (data) => ({
                track: "X3" as const,
                chapter: userData.track1Unlocked,
                blocked: Boolean(data?.blocked),
              }),
            ),
          );
        }

        if (userData.track2Unlocked > 0) {
          checks.push(
            fetchTrack2Matrix(address, userData.track2Unlocked).then(
              (data) => ({
                track: "X6" as const,
                chapter: userData.track2Unlocked,
                blocked: Boolean(data?.blocked),
              }),
            ),
          );
        }

        const results = await Promise.all(checks);
        setBlockedChapters(
          results
            .filter((item) => item.blocked)
            .map(({ track, chapter }) => ({ track, chapter })),
        );
      } catch (error) {
        console.error("Failed to load blocked chapter state:", error);
        setBlockedChapters([]);
      }
    };

    void loadBlockedChapters();
  }, [
    address,
    dashboardState,
    fetchTrack1Matrix,
    fetchTrack2Matrix,
    userData?.exists,
    userData?.track1Unlocked,
    userData?.track2Unlocked,
  ]);

  useEffect(() => {
    const timerId = window.setInterval(() => {
      setCurrentTime(Date.now());
    }, 30000);

    return () => window.clearInterval(timerId);
  }, []);

  useEffect(() => {
    if (dashboardState !== "dashboard") {
      setFeatureCarouselIndex(0);
      return;
    }

    const intervalId = window.setInterval(() => {
      setFeatureCarouselIndex(
        (current) => (current + 1) % upcomingFeatures.length,
      );
    }, 5000);

    return () => window.clearInterval(intervalId);
  }, [dashboardState, upcomingFeatures.length]);

  // Show landing page if not connected
  if (!isConnected) {
    return <RicoMatrixLandingPage />;
  }

  // Show loading state
  if (loading && !userData) {
    return (
      <>
        <Header />
        <div className="theme-shell flex min-h-[calc(100vh-4rem)] flex-col items-center justify-center px-4">
          <div className="text-center mb-8">
            <p className="theme-kicker justify-center">
              {t("loading.subtitle")}
            </p>
            <h1 className="theme-title mb-3 text-3xl md:text-4xl">
              {t("loading.title")}
            </h1>
            <p className="theme-copy text-sm md:text-base">
              {t("loading.description")}
            </p>
          </div>
          <div className="flex justify-center items-center">
            <div className="relative">
              <div className="absolute inset-0 blur-xl opacity-40 bg-yellow-400/40 rounded-full" />
              <div className="relative animate-spin rounded-full h-12 w-12 border-2 border-yellow-400 border-t-transparent" />
            </div>
          </div>
        </div>
      </>
    );
  }

  // Render based on user state
  return (
    <>
      <Header />
      {dataRefreshing && (
        <div className="fixed left-1/2 top-24 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full border border-yellow-400/30 bg-slate-950/90 px-4 py-2 text-xs font-semibold text-yellow-100 shadow-[0_10px_30px_rgba(0,0,0,0.35)] backdrop-blur">
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-yellow-300 border-t-transparent" />
          <span>Refreshing data</span>
        </div>
      )}
      <div className="theme-shell theme-page-shell">
        <div className="theme-container px-4">
          {/* Header - Show for all states except landing */}
          <div className={`mx-auto mb-8 max-w-4xl text-center md:mb-10 lg:mb-12 ${dashboardState === "dashboard" ? "hidden md:block" : ""}`}>
            <p className="theme-kicker justify-center mb-3">
              {dashboardState === "register"
                  ? "WELCOME TO RICO MATRIX"
                  : t("header.subtitle")}
            </p>
            <h1 className="theme-title mb-3 text-3xl md:text-4xl">
              {dashboardState === "register"
                  ? "Join RICO Matrix"
                  : t("header.title")}
            </h1>
            <p className="theme-copy max-w-2xl mx-auto text-sm md:text-base">
              {dashboardState === "register"
                  ? "Start your journey with RICO Matrix and unlock earning opportunities"
                  : t("header.description")}
            </p>

            {/* RICO Token Announcement - only show on dashboard */}
            {dashboardState === "dashboard" &&
              globalRicoFarming?.[0] &&
              parseFloat(formatUnitsSafe(globalRicoFarming[0])) > 0 && (
                <div className="mt-4">
                  <div className="inline-flex items-center gap-2 rounded-full border border-yellow-400/50 bg-yellow-500/10 px-4 py-2 text-xs md:text-sm font-medium text-yellow-100 hover:bg-yellow-500/20 transition-all">
                    <span className="text-base">🪙</span>
                    <span>{t("header.ricoAnnouncement")}</span>
                  </div>
                </div>
              )}

            {dashboardState === "dashboard" && (
              <div className="mx-auto mt-4 max-w-3xl">
                <div className="theme-card-compact flex flex-col gap-3 px-4 py-3 text-left sm:flex-row sm:items-center sm:justify-between">
                  <div
                    className="flex items-center gap-2 text-xs text-slate-300"
                    title={
                      isHubChain
                        ? "You are on the BSC hub. Account data and transactions are both handled on the hub chain."
                        : `You are on the ${activeChain.name} spoke. Account data is loaded from the BSC hub, and new purchases/registration run on this connected chain.`
                    }
                  >
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                    <span className="font-semibold text-slate-100">{activeChain.name}</span>
                    <span className="text-slate-500">· {dataScopeLabel}</span>
                  </div>

                  <div className="flex items-center gap-2">
                    <a
                      href={activeFeature?.href}
                      target={activeFeature?.href?.startsWith("http") ? "_blank" : undefined}
                      rel={activeFeature?.href?.startsWith("http") ? "noreferrer" : undefined}
                      className="group flex min-w-0 items-center gap-2 text-xs"
                    >
                      <span className="shrink-0 rounded-full border border-cyan-400/20 bg-cyan-400/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-cyan-100">
                        {activeFeature?.status}
                      </span>
                      <span
                        key={featureCarouselIndex}
                        className="dashboard-feature-carousel truncate font-medium text-slate-200 transition-colors group-hover:text-cyan-100"
                      >
                        {activeFeature?.title}
                      </span>
                      <span className="shrink-0 text-cyan-300 transition-transform group-hover:translate-x-0.5">
                        →
                      </span>
                    </a>

                    <div className="flex shrink-0 items-center gap-1">
                      {upcomingFeatures.map((feature, index) => (
                        <button
                          key={feature.title}
                          type="button"
                          aria-label={feature.title}
                          onClick={() => setFeatureCarouselIndex(index)}
                          className={`h-1.5 rounded-full transition-all ${
                            index === featureCarouselIndex
                              ? "w-4 bg-cyan-300"
                              : "w-1.5 bg-white/20 hover:bg-white/35"
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

          </div>

          {/* Show Registration Section if new user */}
          {dashboardState === "register" && (
            <div className="mb-8 md:mb-10 lg:mb-12">
              <div className="theme-panel p-4 sm:p-5 md:p-6 lg:p-7">
                <RegistrationSection
                  referralAddress={urlReferral}
                  onRegistrationComplete={handleRegistrationComplete}
                />
              </div>
            </div>
          )}

          {/* Show Full Dashboard if user exists */}
          {dashboardState === "dashboard" && (
            <>
              <FestivalAnnouncement />
              <PromoBanner />
              {blockedChapters.length > 0 && (
                <section className="mb-6 rounded-2xl border border-red-500/35 bg-red-500/10 p-5 shadow-[0_0_28px_rgba(127,29,29,0.22)]">
                  <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-red-200">
                        {t("blockedChapter.kicker")}
                      </p>
                      <h2 className="mt-2 text-xl font-semibold text-slate-50">
                        {t("blockedChapter.title")}
                      </h2>
                      <p className="mt-2 max-w-3xl text-sm text-slate-300">
                        {t("blockedChapter.description")}
                      </p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        {blockedChapters.map((item) => (
                          <span
                            key={`${item.track}-${item.chapter}`}
                            className="inline-flex items-center rounded-full border border-red-400/35 bg-black/30 px-3 py-1 text-xs font-semibold uppercase tracking-[0.14em] text-red-100"
                          >
                            {t("blockedChapter.item", {
                              track: item.track,
                              chapter: item.chapter,
                            })}
                          </span>
                        ))}
                      </div>
                    </div>
                    <Link
                      href="/chapters"
                      className="inline-flex items-center justify-center rounded-xl bg-red-400 px-5 py-3 text-sm font-semibold text-black transition hover:bg-red-300"
                    >
                      {t("blockedChapter.action")}
                    </Link>
                  </div>
                </section>
              )}

              <div className="md:hidden">
                <MobileDashboard
                  userData={userData}
                  topEarners={topEarners}
                  topReferrers={topReferrers}
                  isClaimingRoyalty={isClaimingRoyalty}
                  onClaimRoyalty={async () => {
                    try {
                      setIsClaimingRoyalty(true);
                      await claimRoyalty();
                    } finally {
                      setIsClaimingRoyalty(false);
                    }
                  }}
                  isClaimingRico={isClaimingRico}
                  onClaimRico={async () => {
                    try {
                      setIsClaimingRico(true);
                      await claimRico();
                    } finally {
                      setIsClaimingRico(false);
                    }
                  }}
                />
              </div>

              {/* Main Content Grid */}
              <div className="mb-8 hidden grid-cols-1 md:grid items-stretch gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1.8fr)] lg:gap-8 xl:gap-10">
                {/* Left Column - Profile */}
                <motion.div
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.4 }}
                  className="space-y-6 order-2 lg:order-1 h-full"
                >
                  <div className="theme-panel h-full p-5">
                    <ProfileInfo
                      userData={userData}
                      rewardTokenAddress={rewardTokenAddress}
                      isClaimingRico={isClaimingRico}
                      onClaimRico={async () => {
                        try {
                          setIsClaimingRico(true);
                          await claimRico();
                        } finally {
                          setIsClaimingRico(false);
                        }
                      }}
                      isClaimingRoyalty={isClaimingRoyalty}
                      onClaimRoyalty={async () => {
                        try {
                          setIsClaimingRoyalty(true);
                          await claimRoyalty();
                        } finally {
                          setIsClaimingRoyalty(false);
                        }
                      }}
                    />
                  </div>
                </motion.div>

                {/* Right Column - Stats & Content */}
                <motion.div
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.4, delay: 0.08 }}
                  className="space-y-6 lg:space-y-8 order-1 lg:order-2 h-full"
                >
                  <GlobalSalesTicker />

                  {/* Stats Overview + Royalty Buttons */}
                  <div className="theme-panel p-5 md:p-6">
                    <Stats
                      userData={userData}
                      globalStats={globalStats}
                      globalRicoFarming={globalRicoFarming}
                    />

                  </div>

                  {/* RICO Farming Section */}

                  <div className="theme-panel p-5 md:p-6">
                    <ProfileStats userData={userData} />
                  </div>
                  <ReferralSection />
                </motion.div>
              </div>

              {/* Leaderboards Section */}
              <div className="hidden md:block">
                <Leaderboards
                  topEarners={topEarners}
                  topReferrers={topReferrers}
                />

                <div className="mt-8">
                  <GlobalPanel totalReaders={totalReaders} />
                </div>
              </div>
            </>
          )}
        </div>
        <SiteFooter />
      </div>
      <style jsx>{`
        .dashboard-feature-carousel {
          animation: dashboardFeatureFade 0.5s ease;
        }

        @keyframes dashboardFeatureFade {
          from {
            opacity: 0;
            transform: translateY(8px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }
      `}</style>
    </>
  );
}
