"use client";

import { MigrationModal } from "@rico-matrix/ui";
import {
  MIGRATION_APP_URL,
  formatCountdown,
  formatRico,
  useMigrationPrompt,
} from "@rico-matrix/contracts";

/**
 * App-wide migration notice for the main app.
 *
 * Mounted in the root layout rather than on a page: the window has a hard
 * deadline, so a user who lands on /chapters or /matrix needs to see it just
 * as much as one who lands on the dashboard.
 *
 * The CTA leaves for the staking app, where the migrators are configured.
 */
export const MigrationNotice = () => {
  const { open, urgency, status, dismiss, close } = useMigrationPrompt();

  return (
    <MigrationModal
      open={open}
      onClose={close}
      onDismiss={dismiss}
      ctaHref={MIGRATION_APP_URL}
      ctaExternal
      legacyBalance={
        status.hasTokensToMigrate
          ? `${formatRico(status.legacyBalance)} $RICO`
          : undefined
      }
      legacyStake={
        status.stakeStep !== "none" && status.stakeStep !== "done"
          ? `${formatRico(status.legacyStakeTotal)} $RICO`
          : undefined
      }
      countdown={formatCountdown(status.secondsLeft)}
      urgency={urgency}
    />
  );
};
