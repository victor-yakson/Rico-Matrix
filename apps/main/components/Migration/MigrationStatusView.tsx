"use client";

import {
  MicroLabel,
  PanelBand,
  PanelCard,
  PanelChip,
  PanelEmpty,
  PanelHeader,
  PanelHeading,
  PanelNotice,
  PanelPageHeading,
  PanelTarget,
  PanelTile,
  PanelTrack,
  SplitActions,
  type PanelTrackTone,
} from "@rico-matrix/ui";
import { formatCountdown, formatRico, type LegacyHoldings, type MigrationStatus } from "@rico-matrix/contracts";

export type MigrationStatusViewProps = {
  status: Omit<MigrationStatus, "refetch">;
  connected: boolean;
  /** Where the migration actually runs (the staking app). */
  migrateUrl: string;
  /** What will carry across, read before the migrators are deployed. */
  upcoming?: LegacyHoldings;
};

const STEPS = ["snapshot", "unstake", "migrate"] as const;

const STEP_COPY = {
  snapshot: { title: "Snapshot", now: "Record your locks before unstaking" },
  unstake: { title: "Unstake", now: "Withdraw from the old contract" },
  migrate: { title: "Migrate", now: "Swap and reopen on original terms" },
} as const;

/** "128.4K" at 100k and above, whole tokens below. */
const ricoShort = (v: bigint) => {
  const n = Number(v / BigInt(10) ** BigInt(18));
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 100_000) return `${(n / 1_000).toFixed(1)}K`;
  return n.toLocaleString("en-US");
};

const date = (s: number) =>
  new Date(s * 1000).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });

/**
 * The main app's migration page: what this wallet still has to do, in the
 * position-card design. Read-only — every transaction happens in the staking
 * app, which the action bar hands off to.
 */
export const MigrationStatusView = ({ status, connected, migrateUrl, upcoming }: MigrationStatusViewProps) => {
  const heading = (
    <PanelPageHeading kicker="Token Migration" title="Move to the new $RICO">
      Legacy RICO swaps one for one into the new token, and staked positions carry across with their original start
      dates and rates. The window is open for 30 days.
    </PanelPageHeading>
  );

  if (!status.live) {
    const zero = BigInt(0);
    const h = upcoming;
    const positions = h?.positions ?? [];
    return (
      <div className="mx-auto w-full max-w-3xl space-y-5">
        {heading}
        <PanelNotice tone="gold">
          <b>Migration opens soon.</b> Nothing to do yet — here is what will carry across from this wallet.
        </PanelNotice>
        {!connected ? (
          <PanelEmpty title="Connect your wallet" body="We will show your old RICO balance and staked positions." />
        ) : (
          <>
            <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
              <PanelTile label="Old RICO" value={formatRico(h?.balance ?? zero)} sub="swaps 1:1" />
              <PanelTile label="You will get" value={formatRico(h?.balance ?? zero)} tone="green" sub="RICO MATRIX" />
              <PanelTile label="Old stake" value={formatRico(h?.stakedTotal ?? zero)} sub={`${positions.length} positions`} />
              <PanelTile label="Window" value="Not open" tone="gold" sub="30 days once live" />
            </div>
            <PanelCard>
              <PanelHeader
                title="MIGRATE"
                subtitle="Opens soon"
                tag="PREVIEW"
                chips={<PanelChip tone="gold">Soon</PanelChip>}
              />
              <PanelBand>
                <PanelHeading left="Will carry across" right={`${positions.length} positions`} tone="gold" />
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <PanelTarget
                    title="Token swap"
                    status={(h?.balance ?? zero) > zero ? "PENDING" : "NONE"}
                    statusTone={(h?.balance ?? zero) > zero ? "gold" : "muted"}
                    value={`${formatRico(h?.balance ?? zero)} RICO`}
                    valueTone="white"
                    helper="One for one; old tokens are burned"
                  />
                  <PanelTarget
                    title="Stake move"
                    status={positions.length ? "PENDING" : "NONE"}
                    statusTone={positions.length ? "gold" : "muted"}
                    value={`${formatRico(h?.stakedTotal ?? zero)} RICO`}
                    valueTone="white"
                    helper={h?.loading ? "Reading positions…" : "Original rates and dates kept"}
                  />
                </div>
              </PanelBand>
              <SplitActions
                left={{ label: "Staking app", onClick: () => window.location.assign(migrateUrl), hint: "keep staking as normal" }}
                right={{ label: "Rewards", onClick: () => window.location.assign("/rewards"), hint: "cashback & thrones" }}
              />
            </PanelCard>
          </>
        )}
      </div>
    );
  }

  if (!connected) {
    return (
      <div className="mx-auto w-full max-w-3xl space-y-5">
        {heading}
        <PanelEmpty title="Connect your wallet" body="We will check whether this wallet holds legacy RICO or has a stake to move." />
      </div>
    );
  }

  const step = status.stakeStep;
  const hasStake = step !== "none";
  const stepIndex = step === "done" ? 3 : step === "none" ? -1 : STEPS.indexOf(step);
  const toneFor = (i: number): PanelTrackTone =>
    step === "done" || i < stepIndex ? "done" : i === stepIndex ? "ready" : "pending";
  const go = () => window.location.assign(migrateUrl);

  return (
    <div className="mx-auto w-full max-w-3xl space-y-5">
      {heading}

      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        <PanelTile label="Legacy balance" value={formatRico(status.legacyBalance)} sub="old RICO" />
        <PanelTile label="New balance" value={formatRico(status.newTokenBalance)} tone="green" sub="RICO MATRIX" />
        <PanelTile label="Legacy staked" value={formatRico(status.legacyStakeTotal)} sub="old staking" />
        <PanelTile label="New staked" value={formatRico(status.newStakeTotal)} tone="green" sub="new staking" />
      </div>

      <PanelCard>
        <PanelHeader
          title="MIGRATE"
          subtitle={status.hasWorkToDo ? "Action needed" : "All set"}
          tag="READ-ONLY"
          accent={status.deadline ? `Window closes ${date(status.deadline)}` : undefined}
          chips={
            <>
              <PanelChip tone={status.isOpen ? "green" : "red"}>{status.isOpen ? "Open" : "Closed"}</PanelChip>
              <PanelChip tone="dark">{status.isOpen ? formatCountdown(status.secondsLeft) : "—"}</PanelChip>
            </>
          }
        />

        <PanelBand>
          <div className="grid grid-cols-3 gap-3">
            <div className="min-w-0">
              <MicroLabel>To swap</MicroLabel>
              <div className="mt-1 truncate font-mono text-[15px] font-bold tabular-nums text-white">
                {ricoShort(status.legacyBalance)}
              </div>
            </div>
            <div className="min-w-0">
              <MicroLabel>To move</MicroLabel>
              <div className="mt-1 truncate font-mono text-[15px] font-bold tabular-nums text-white">
                {step === "done" ? "0" : ricoShort(status.legacyStakeTotal)}
              </div>
            </div>
            <div className="min-w-0 text-right">
              <MicroLabel>Receive</MicroLabel>
              <div className="mt-1 truncate font-mono text-[17px] font-bold tabular-nums text-[#4fd1a1]">
                +{ricoShort(status.amountIfAll)}
              </div>
            </div>
          </div>
        </PanelBand>

        <PanelBand>
          <PanelHeading left="What is left" right={status.hasWorkToDo ? "Continue in staking" : "Nothing"} />
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <PanelTarget
              title="Token swap"
              status={status.hasTokensToMigrate ? "TO DO" : "DONE"}
              statusTone={status.hasTokensToMigrate ? "gold" : "green"}
              value={status.hasTokensToMigrate ? `${formatRico(status.legacyBalance)} RICO` : "—"}
              valueTone={status.hasTokensToMigrate ? "white" : "dim"}
              helper={
                status.hasTokensToMigrate
                  ? "One for one; old tokens are burned"
                  : status.alreadyMigrated > BigInt(0)
                    ? `${formatRico(status.alreadyMigrated)} RICO swapped`
                    : "No legacy RICO in this wallet"
              }
            />
            <PanelTarget
              title="Stake move"
              status={!hasStake ? "NONE" : step === "done" ? "DONE" : `STEP ${stepIndex + 1}/3`}
              statusTone={!hasStake ? "muted" : step === "done" ? "green" : "gold"}
              value={hasStake ? `${formatRico(status.legacyStakeTotal)} RICO` : "—"}
              valueTone={hasStake && step !== "done" ? "white" : "dim"}
              helper={
                !hasStake
                  ? "No positions on the old staking contract"
                  : step === "done"
                    ? "Positions reopened on original terms"
                    : STEP_COPY[step].now
              }
            />
          </div>

          {hasStake && (
            <div className="mt-4">
              <PanelTrack
                progress={step === "done" ? 1 : Math.max(0, stepIndex) / 2}
                nodes={[
                  { label: "SNAP", at: 0, tone: toneFor(0) },
                  { label: "EXIT", at: 0.5, tone: toneFor(1) },
                  { label: "MOVE", at: 1, tone: step === "done" ? "final" : toneFor(2) },
                ]}
              />
              {step === "snapshot" && (
                <div className="mt-3">
                  <PanelNotice tone="gold">
                    <b>Snapshot before you unstake</b> — unstaking erases the records the migration copies.
                  </PanelNotice>
                </div>
              )}
            </div>
          )}

          <div className="mt-4 flex flex-wrap gap-1.5">
            <PanelChip tone="green" className="!text-[10.5px]">1:1 swap</PanelChip>
            <PanelChip tone="gold" className="!text-[10.5px]">Original rates kept</PanelChip>
            <PanelChip tone="muted" className="!text-[10.5px]">Runs in staking app</PanelChip>
          </div>
        </PanelBand>

        <SplitActions
          left={{
            label: status.hasWorkToDo ? "Migrate now" : "Open staking",
            onClick: go,
            hint: "staking app ↗",
          }}
          right={{
            label: "Rewards",
            onClick: () => window.location.assign("/rewards"),
            hint: "cashback & thrones",
          }}
        />
      </PanelCard>
    </div>
  );
};
