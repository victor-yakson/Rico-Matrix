"use client";

import { useMemo, useState } from "react";
import { notFound } from "next/navigation";
import { toast } from "sonner";
import { useNowSeconds } from "@rico-matrix/ui";
import type { MigrationStatus } from "@rico-matrix/contracts";

import { Header } from "@/components/Navigation/AppHeader";
import { MigrationView } from "@/components/Migration/MigrationView";

/**
 * Development-only preview of the migration page with fixture state and a
 * switcher for each stage of the stake flow. 404s in production builds.
 */
const E18 = BigInt(10) ** BigInt(18);
const rico = (n: number) => BigInt(n) * E18;
const DAY = 86_400;

type Stage = MigrationStatus["stakeStep"];
const STAGES: Stage[] = ["snapshot", "unstake", "migrate", "done", "none"];

const fixture = (anchor: number, stage: Stage): Omit<MigrationStatus, "refetch"> => {
  const positions = [
    { index: 0, amount: rico(50_000), startTime: anchor - 400 * DAY, duration: 365 * DAY, apyBps: 11_000 },
    { index: 1, amount: rico(20_000), startTime: anchor - 60 * DAY, duration: 180 * DAY, apyBps: 3_500 },
  ].map((p) => ({ ...p, endsAt: p.startTime + p.duration, locked: anchor < p.startTime + p.duration }));

  const unstaked = stage === "migrate" || stage === "done";
  return {
    live: true,
    stakeLive: true,
    isLoading: false,
    isOpen: true,
    startedAt: anchor - 12 * DAY,
    deadline: anchor + 18 * DAY,
    secondsLeft: 18 * DAY,
    contractDeadline: 1_790_592_000,
    closesEarly: false,
    legacyBalance: stage === "unstake" ? BigInt(0) : stage === "migrate" ? rico(66_000) : rico(128_400),
    legacyAllowance: BigInt(0),
    newTokenBalance: rico(stage === "done" ? 4_000 : 4_000),
    amountIfAll: stage === "unstake" ? BigInt(0) : stage === "migrate" ? rico(66_000) : rico(128_400),
    alreadyMigrated: rico(12_000),
    needsApproval: true,
    // A funded reserve, so the preview shows the happy path. Drop `reserve` to
    // 0 to preview the unfunded state the contracts are actually in today.
    reserve: rico(5_000_000),
    reserveCoversUser: true,
    reserveEmpty: false,
    migrationPaused: false,
    stakeMigrationPaused: false,
    canMigrateTokens: true,
    hasTokensToMigrate: stage !== "unstake",
    legacyPositions: stage === "snapshot" || stage === "unstake" ? positions : [],
    legacyStakeTotal: stage === "none" ? BigInt(0) : rico(70_000),
    legacyKarma: rico(4_200),
    snapshotTaken: stage !== "snapshot" && stage !== "none",
    stakeMigrated: stage === "done",
    newStakeTotal: stage === "done" ? rico(70_000) : BigInt(0),
    compensationPool: rico(1_000_000),
    compensationEnabled: true,
    stakeAllowance: unstaked && stage === "done" ? rico(66_000) : BigInt(0),
    // Mirrors the contract: snapshot less the 20% penalty ceiling. At the
    // "unstake" stage the wallet is empty, so the whole amount is missing.
    stakeMinimumReturn: stage === "none" ? BigInt(0) : rico(56_000),
    stakeShortfall: stage === "unstake" ? rico(56_000) : BigInt(0),
    // A stake migration in flight holds back what it still needs.
    reservedForStake: stage === "migrate" ? rico(56_000) : BigInt(0),
    swappableBalance:
      stage === "migrate" ? rico(10_000) : stage === "unstake" ? BigInt(0) : rico(128_400),
    // V2 reports these; the UI no longer derives the floor itself.
    stakeClosedSoFar: stage === "none" ? BigInt(0) : rico(70_000),
    stakeWouldCredit: stage === "none" ? BigInt(0) : rico(70_000),
    stakePoolCovers: true,
    canMigrateStake: stage === "migrate",
    stakeStep: stage,
    hasWorkToDo: true,
  };
};

const previewOnly = () => toast.info("Preview only — no transaction sent.");

export default function MigratePreviewPage() {
  const [stage, setStage] = useState<Stage>("snapshot");
  const now = useNowSeconds();
  const hour = Math.floor(now / 3600);
  const status = useMemo(() => (hour > 0 ? fixture(hour * 3600, stage) : null), [hour, stage]);

  if (process.env.NODE_ENV === "production") notFound();

  return (
    <>
      <Header />
      <div className="theme-shell theme-page-shell">
        <div className="theme-container px-4 sm:px-6 lg:px-8">
          <div className="mx-auto mb-4 flex max-w-6xl flex-wrap items-center justify-center gap-2 rounded-lg border border-dashed border-white/15 px-3 py-2 font-mono text-[11px] text-white/60">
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
          {status && (
            <MigrationView
              status={status}
              connected
              wrongChain={false}
              pending={null}
              onMigrateTokens={previewOnly}
              onSnapshot={previewOnly}
              onUnstakeLegacy={previewOnly}
              onMigrateStake={previewOnly}
            />
          )}
        </div>
      </div>
    </>
  );
}
