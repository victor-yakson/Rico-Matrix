"use client";

import { Header } from "../../components/Navigation/AppHeader";
import { TeamBonusView } from "../../components/TeamBonus/TeamBonusView";
import { useTeamBonus } from "../../hooks/useTeamBonus";

export default function TeamBonusPage() {
  const teamBonus = useTeamBonus();
  return (
    <>
      <Header />
      <div className="theme-shell theme-page-shell">
        <div className="theme-container px-4 sm:px-6 lg:px-8">
          <TeamBonusView {...teamBonus} />
        </div>
      </div>
    </>
  );
}
