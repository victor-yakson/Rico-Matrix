"use client";

import { MigrationModal } from "@rico-matrix/ui";
import {
  formatCountdown,
  formatRico,
  useMigrationPrompt,
} from "@rico-matrix/contracts";

/**
 * App-wide migration notice for the staking app.
 *
 * Same notice as the main app's, but the CTA is an in-app route: the
 * migrators are configured here, so there is nowhere to hand off to.
 */
export const MigrationNotice = () => {
  const { open, urgency, status, dismiss, close } = useMigrationPrompt();

  return (
    <MigrationModal
      open={open}
      onClose={close}
      onDismiss={dismiss}
      ctaHref="/migrate"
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
