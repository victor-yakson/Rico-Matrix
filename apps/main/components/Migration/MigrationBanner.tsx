"use client";

import { PanelCallout } from "@rico-matrix/ui";
import {
  MIGRATION_APP_URL,
  formatCountdown,
  formatRico,
  useMigrationStatus,
} from "@rico-matrix/contracts";

type MigrationBannerProps = {
  /** Drops the explanatory line, for dense pages like the dashboard. */
  compact?: boolean;
  className?: string;
};

/**
 * Migration call to action for the main app.
 *
 * Deliberately read-only: the migrators are configured in the staking app, so
 * this shows the user what they still have to do and sends them there. Keeping
 * one write path means the two apps can never disagree about the flow.
 *
 * Renders nothing when there is nothing to do — not deployed, window closed,
 * or this wallet already migrated.
 */
export const MigrationBanner = ({ compact = false, className = "" }: MigrationBannerProps) => {
  const status = useMigrationStatus();

  if (!status.live || !status.isOpen || !status.hasWorkToDo) return null;

  const tasks: string[] = [];
  if (status.hasTokensToMigrate) tasks.push(`${formatRico(status.legacyBalance)} legacy RICO to swap`);
  if (status.stakeStep !== "none" && status.stakeStep !== "done") {
    tasks.push(`${formatRico(status.legacyStakeTotal)} RICO still on the old staking contract`);
  }

  return (
    <PanelCallout
      className={className}
      kicker="Token migration"
      chip={`${formatCountdown(status.secondsLeft)} left`}
      chipTone={status.secondsLeft < 7 * 86_400 ? "red" : "gold"}
      title={`You have ${tasks.join(" and ")}`}
      body={compact ? undefined : "Swap one for one. Staked positions keep their original start dates and rates."}
      ctaLabel="Migrate now →"
      ctaHref={MIGRATION_APP_URL}
      external
    />
  );
};
