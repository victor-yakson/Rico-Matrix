"use client";

import Link from "next/link";
import { Header } from "../../components/Navigation/AppHeader";
import { TeamBonusView } from "../../components/TeamBonus/TeamBonusView";
import { useTeamBonus } from "../../hooks/useTeamBonus";

// Show a "Coming soon" screen instead of the live rank system. Flip to false to open it.
const TEAM_BONUS_COMING_SOON = true;

function LiveTeamBonus() {
  const teamBonus = useTeamBonus();
  return <TeamBonusView {...teamBonus} />;
}

function ComingSoon() {
  return (
    <div className="mx-auto max-w-2xl py-10 sm:py-16">
      <div className="relative overflow-hidden rounded-3xl border border-yellow-500/25 bg-gradient-to-b from-slate-900/90 via-slate-950 to-black p-8 text-center shadow-[0_0_60px_rgba(250,204,21,0.10)] sm:p-12">
        <div className="pointer-events-none absolute inset-x-0 -top-24 h-48 bg-[radial-gradient(circle_at_top,_rgba(250,204,21,0.22),_transparent_70%)]" />
        <div className="relative mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-yellow-400/10 text-4xl ring-1 ring-yellow-400/40">
          ♛
        </div>
        <p className="relative mt-6 text-[0.7rem] font-semibold uppercase tracking-[0.35em] text-yellow-300/80">
          Team Career Bonus
        </p>
        <h1 className="relative mt-3 font-serif text-4xl font-semibold text-slate-50 sm:text-5xl">Coming soon</h1>
        <p className="relative mx-auto mt-4 max-w-md text-sm leading-relaxed text-slate-400 sm:text-base">
          Reach career ranks as your team grows across balanced legs, and choose a cash or physical reward
          for each rank. Your team volume already counts toward it.
        </p>
        <div className="relative mt-8 flex flex-col justify-center gap-3 sm:flex-row">
          <Link
            href="/chapters"
            className="inline-flex items-center justify-center rounded-xl bg-gradient-to-r from-yellow-300 via-amber-400 to-yellow-500 px-6 py-3 text-sm font-semibold text-black transition hover:brightness-110"
          >
            Buy Packages 📦
          </Link>
          <Link
            href="/"
            className="inline-flex items-center justify-center rounded-xl border border-slate-700 bg-slate-900/70 px-6 py-3 text-sm font-semibold text-slate-200 transition hover:border-yellow-500/40 hover:text-yellow-100"
          >
            Back to Dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function TeamBonusPage() {
  return (
    <>
      <Header />
      <div className="theme-shell theme-page-shell">
        <div className="theme-container px-4 sm:px-6 lg:px-8">
          {TEAM_BONUS_COMING_SOON ? <ComingSoon /> : <LiveTeamBonus />}
        </div>
      </div>
    </>
  );
}
