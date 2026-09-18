"use client";

import { useAccount } from "wagmi";
import { MIGRATION_APP_URL, useLegacyHoldings, useMigrationStatus } from "@rico-matrix/contracts";

import { Header } from "../../components/Navigation/AppHeader";
import { MigrationStatusView } from "../../components/Migration/MigrationStatusView";

/**
 * The main app's migration entry point.
 *
 * Read-only by design. It answers "do I need to do anything, and how long have
 * I got" and then routes to the staking app, which is where the migrators are
 * configured and where every migration transaction is actually sent.
 */
export default function MigratePage() {
  const { isConnected } = useAccount();
  const status = useMigrationStatus();
  const upcoming = useLegacyHoldings(!status.live);

  return (
    <>
      <Header />
      <div className="theme-shell theme-page-shell">
        <div className="theme-container px-4 sm:px-6 lg:px-8">
          <MigrationStatusView
            status={status}
            connected={isConnected}
            migrateUrl={MIGRATION_APP_URL}
            upcoming={upcoming}
          />
        </div>
      </div>
    </>
  );
}
