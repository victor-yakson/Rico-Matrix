"use client";

import { PanelCallout } from "@rico-matrix/ui";
import { formatCountdown, formatRico, useMigrationStatus } from "@rico-matrix/contracts";

/**
 * In-app nudge toward /migrate, shown on the staking dashboard. Uses an
 * in-app route, unlike the main app's banner which links across apps.
 *
 * Renders nothing when there is nothing to do.
 */
export const MigrationCallout = ({ className = "" }: { className?: string }) => {
  const status = useMigrationStatus();

  if (!status.live || !status.isOpen || !status.hasWorkToDo) return null;

  const parts: string[] = [];
  if (status.hasTokensToMigrate) parts.push(`${formatRico(status.legacyBalance)} RICO to swap`);
  if (status.stakeStep !== "none" && status.stakeStep !== "done") {
    parts.push(`${formatRico(status.legacyStakeTotal)} RICO on the old staking contract`);
  }

  return (
    <PanelCallout
      className={className}
      kicker="Token migration"
      chip={`${formatCountdown(status.secondsLeft)} left`}
      chipTone={status.secondsLeft < 7 * 86_400 ? "red" : "gold"}
      title={`You have ${parts.join(" and ")}`}
      body="Staked positions keep their original start dates and rates."
      ctaLabel="Migrate now →"
      ctaHref="/migrate"
    />
  );
};
