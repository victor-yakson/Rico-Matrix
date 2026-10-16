"use client";

import { useState } from "react";
import { notFound } from "next/navigation";
import type { MigrationStatus } from "@rico-matrix/contracts";

import { Header } from "../../../components/Navigation/AppHeader";
import { MigrationStatusView } from "../../../components/Migration/MigrationStatusView";

/**
 * Development-only preview of the main app's migration status page.
 * 404s in production builds.
 */
const E18 = BigInt(10) ** BigInt(18);
const rico = (n: number) => BigInt(n) * E18;
type Stage = MigrationStatus["stakeStep"];
const STAGES: Stage[] = ["snapshot", "unstake", "migrate", "done", "none"];

const fixture = (stage: Stage): Omit<MigrationStatus, "refetch"> => ({
  live: true,
  stakeLive: true,
  isLoading: false,
  isOpen: true,
  startedAt: 1_788_000_000,
  deadline: 1_790_592_000,
  secondsLeft: 18 * 86_400 + 7 * 3_600,
  contractDeadline: 1_790_592_000,
  closesEarly: false,
  legacyBalance: stage === "done" ? BigInt(0) : rico(128_400),
  legacyAllowance: BigInt(0),
  newTokenBalance: rico(4_000),
  amountIfAll: stage === "done" ? BigInt(0) : rico(128_400),
  alreadyMigrated: rico(12_000),
  needsApproval: true,
  hasTokensToMigrate: stage !== "done",
  // A funded reserve, so the preview shows the happy path. Drop `reserve` to 0
  // to preview the unfunded state the contracts are actually in today.
  reserve: rico(5_000_000),
  reserveCoversUser: true,
  reserveEmpty: false,
  migrationPaused: false,
  stakeMigrationPaused: false,
  canMigrateTokens: stage !== "done",
  legacyPositions: [],
  legacyStakeTotal: stage === "none" ? BigInt(0) : rico(70_000),
  legacyKarma: rico(4_200),
  snapshotTaken: stage !== "snapshot",
  stakeMigrated: stage === "done",
  newStakeTotal: stage === "done" ? rico(70_000) : BigInt(0),
  compensationPool: rico(1_000_000),
  compensationEnabled: true,
  stakeAllowance: BigInt(0),
  stakeMinimumReturn: stage === "none" ? BigInt(0) : rico(56_000),
  stakeShortfall: stage === "unstake" ? rico(56_000) : BigInt(0),
  // A stake migration in flight holds back what it still needs.
  reservedForStake: stage === "migrate" ? rico(56_000) : BigInt(0),
  swappableBalance: stage === "migrate" ? rico(10_000) : stage === "done" ? BigInt(0) : rico(128_400),
  // V2 reports these; the UI no longer derives the floor itself.
  stakeClosedSoFar: stage === "none" ? BigInt(0) : rico(70_000),
  stakeWouldCredit: stage === "none" ? BigInt(0) : rico(70_000),
  stakePoolCovers: true,
  canMigrateStake: stage === "migrate",
  stakeStep: stage,
  hasWorkToDo: stage !== "done",
});

export default function MigratePreviewPage() {
  const [stage, setStage] = useState<Stage>("unstake");
  if (process.env.NODE_ENV === "production") notFound();

  return (
    <>
      <Header />
      <div className="theme-shell theme-page-shell">
        <div className="theme-container px-4 sm:px-6 lg:px-8">
          <div className="mx-auto mb-4 flex max-w-3xl flex-wrap items-center justify-center gap-2 rounded-lg border border-dashed border-white/15 px-3 py-2 font-mono text-[11px] text-white/60">
            DEV PREVIEW · stake stage:
            {STAGES.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setStage(s)}
                className={`rounded px-2 py-0.5 !font-mono ${s === stage ? "bg-[#e8b64c] text-black" : "bg-white/10"}`}
              >
                {s}
              </button>
            ))}
          </div>
          <MigrationStatusView status={fixture(stage)} connected migrateUrl="http://localhost:3001/migrate" />
        </div>
      </div>
    </>
  );
}
