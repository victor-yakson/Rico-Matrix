"use client";

import { useMemo, useState } from "react";
import { formatUnits, parseUnits } from "viem";
import {
  MicroLabel,
  PanelBand,
  PanelCard,
  PanelChip,
  PanelDetails,
  PanelEmpty,
  PanelHeader,
  PanelHeading,
  PanelNotice,
  PanelPageHeading,
  PanelRow,
  PanelTabs,
  PanelTarget,
  PanelTile,
  PanelTrack,
  SplitActions,
  StackIcon,
  SwapIcon,
  cx,
  useNowSeconds,
  type PanelTrackTone,
} from "@rico-matrix/ui";
import {
  RICO_TOKEN_V2_ADDRESS,
  TOKEN_CONTRACT_ADDRESS,
  type LegacyHoldings,
  type LegacyStakePosition,
  type MigrationStatus,
} from "@rico-matrix/contracts";

import {
  DAY_SECONDS,
  formatApy,
  formatDate,
  formatDateTime,
  formatMonth,
  formatRicoAmount,
  formatRicoCompact,
  formatSpan,
  planLabel,
} from "../Staking/stakingMath";

export type MigrationActionKey =
  | "approve-token"
  | "migrate-token"
  | "snapshot"
  | "approve-stake"
  | "migrate-stake"
  | `unstake-${number}`;

export type MigrationViewProps = {
  status: Omit<MigrationStatus, "refetch">;
  connected: boolean;
  wrongChain: boolean;
  pending: MigrationActionKey | null;
  onApproveTokens: (amount: bigint) => void;
  onMigrateTokens: (amount: bigint, all: boolean) => void;
  onSnapshot: () => void;
  onUnstakeLegacy: (index: number) => void;
  onApproveStake: (amount: bigint) => void;
  onMigrateStake: (amount: bigint) => void;
  /** What will carry across, read before the migrators are deployed. */
  upcoming?: LegacyHoldings;
};

type Tab = "swap" | "stake";

const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;

/**
 * The migration page in the position-card design. Presentational, so it can
 * be driven by live contract state or by fixtures (app/dev/migrate-preview).
 */
export const MigrationView = (props: MigrationViewProps) => {
  const { status, connected, wrongChain } = props;
  const now = useNowSeconds();
  const [tab, setTab] = useState<Tab>("swap");

  const clockReady = now > 0;
  const windowLeft = clockReady ? Math.max(0, status.deadline - now) : status.secondsLeft;
  const open = status.isOpen && windowLeft > 0;

  if (!status.live) {
    return (
      <Shell>
        <UpcomingView connected={connected} holdings={props.upcoming} now={now} />
      </Shell>
    );
  }

  if (!connected) {
    return (
      <Shell>
        <PanelEmpty title="Connect your wallet" body="We will load your legacy balance and any staked positions." />
      </Shell>
    );
  }

  const stakeCount = status.stakeStep === "none" || status.stakeStep === "done" ? 0 : status.legacyPositions.length || 1;

  return (
    <Shell>
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        <PanelTile label="Legacy balance" value={formatRicoAmount(status.legacyBalance)} sub="RICO · old token" />
        <PanelTile label="New balance" value={formatRicoAmount(status.newTokenBalance)} tone="green" sub="RICO MATRIX" />
        <PanelTile label="Legacy staked" value={formatRicoAmount(status.legacyStakeTotal)} sub="old staking" />
        <PanelTile
          label="Window"
          value={open ? formatSpan(windowLeft) : "Closed"}
          tone={open && windowLeft > 7 * DAY_SECONDS ? "gold" : "red"}
          sub={status.deadline ? `ends ${formatDate(status.deadline)}` : undefined}
        />
      </div>

      {wrongChain && (
        <PanelNotice tone="red">Switch your wallet to BNB Smart Chain to migrate.</PanelNotice>
      )}
      {!open && (
        <PanelNotice tone="red">
          The migration window has closed. Legacy RICO can no longer be swapped here.
        </PanelNotice>
      )}
      {open && status.reserveEmpty && (
        <PanelNotice tone="red">
          Migration is open but the swap reserve has not been funded yet, so no swap can complete right now. Nothing
          is at risk — your legacy RICO stays in your wallet until a migration succeeds.
        </PanelNotice>
      )}

      {/* The reference's Active | Pending switch — only needed where the two
          cards stack. On wide screens they sit side by side. */}
      <div className="lg:hidden">
        <PanelTabs<Tab>
          value={tab}
          onChange={setTab}
          tabs={[
            { id: "swap", label: "Swap", icon: <SwapIcon />, count: status.hasTokensToMigrate ? 1 : 0 },
            { id: "stake", label: "Stake", icon: <StackIcon />, count: stakeCount },
          ]}
        />
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 lg:items-start">
        <div className={cx("min-w-0", tab !== "swap" && "hidden lg:block")}>
          <SwapCard {...props} now={now} open={open} windowLeft={windowLeft} />
        </div>
        <div className={cx("min-w-0", tab !== "stake" && "hidden lg:block")}>
          <StakeCard {...props} now={now} open={open} />
        </div>
      </div>
    </Shell>
  );
};

const Shell = ({ children }: { children: React.ReactNode }) => (
  <div className="mx-auto w-full max-w-6xl space-y-5">
    <PanelPageHeading kicker="Token Migration" title="Move to the new $RICO">
      Swap legacy RICO one for one, and carry your staked positions across with their original start dates and
      rates. The window is open for 30 days.
    </PanelPageHeading>
    {children}
  </div>
);

// ===================================================================
//                            TOKEN SWAP
// ===================================================================

const SwapCard = ({
  status,
  wrongChain,
  pending,
  onApproveTokens,
  onMigrateTokens,
  now,
  open,
  windowLeft,
}: MigrationViewProps & { now: number; open: boolean; windowLeft: number }) => {
  const [input, setInput] = useState("");
  const [detailsOpen, setDetailsOpen] = useState(false);

  const amount = useMemo(() => {
    if (!input.trim()) return null;
    try {
      return parseUnits(input.trim(), 18);
    } catch {
      return null;
    }
  }, [input]);

  const zero = BigInt(0);
  const typed = input.trim().length > 0;
  const valid = amount !== null && amount > zero && amount <= status.legacyBalance;
  const target = typed ? (valid ? amount! : zero) : status.legacyBalance;
  const migrateAll = !typed || target === status.legacyBalance;
  const needsApproval = target > zero && status.legacyAllowance < target;
  const busy = pending !== null;

  // The 30-day window as a track: opened → week marks → closes.
  const start = status.startedAt || status.deadline - 30 * DAY_SECONDS;
  const span = Math.max(1, status.deadline - start);
  const elapsed = now > 0 ? Math.min(1, Math.max(0, (now - start) / span)) : 0;
  const weekMarks = [7, 14, 21].map((d) => d * DAY_SECONDS).filter((s) => s < span);
  const markTone = (at: number): PanelTrackTone => (now >= start + at ? "done" : "pending");

  const nothing = !status.hasTokensToMigrate;

  // The migrator pays out of a pre-funded reserve rather than minting, so an
  // open window does not mean a swap will go through. Surface the shortfall
  // instead of letting the user spend gas discovering InsufficientReserve.
  const reserveShort = !nothing && !status.reserveCoversUser;
  const reserveNotice = status.migrationPaused
    ? "Migration is paused by the contract owner. No swaps can be made right now."
    : status.reserveEmpty
      ? "The swap reserve is empty, so no migration can be processed yet. Your legacy RICO is safe — check back once the reserve is funded."
      : reserveShort
        ? `The swap reserve currently holds ${formatRicoAmount(status.reserve)} RICO, which does not cover your ${formatRicoAmount(status.legacyBalance)} RICO. Migrate a smaller amount, or wait for the reserve to be topped up.`
        : null;

  return (
    <PanelCard>
      <PanelHeader
        title={
          <>
            RICO<span className="text-[#e8b64c]">·</span>SWAP
          </>
        }
        subtitle={`Legacy → RICO Matrix · ${open ? "open" : "closed"}`}
        tag="1:1"
        accent={status.deadline ? `Window closes ${formatDateTime(status.deadline)}` : undefined}
        chips={
          <>
            <PanelChip tone={open ? "green" : "red"}>{open ? "Open" : "Closed"}</PanelChip>
            <PanelChip tone="dark">BSC</PanelChip>
          </>
        }
      />

      <PanelBand>
        <div className="grid grid-cols-[1fr_auto_1.2fr] gap-3">
          <div className="min-w-0">
            <MicroLabel>You hold</MicroLabel>
            <div className="mt-1 truncate font-mono text-[15px] font-bold tabular-nums text-white">
              {formatRicoCompact(status.legacyBalance)}
            </div>
            <div className="font-mono text-[10.5px] text-[#8b8f98]">old RICO</div>
          </div>
          <div className="text-center">
            <MicroLabel>Rate</MicroLabel>
            <div className="mt-1 font-mono text-[15px] font-bold text-white">1:1</div>
          </div>
          <div className="min-w-0 text-right">
            <MicroLabel>You get</MicroLabel>
            <div className="mt-1 truncate font-mono text-[17px] font-bold tabular-nums text-[#4fd1a1]">
              +{formatRicoCompact(status.amountIfAll)}
            </div>
            <div className="font-mono text-[10.5px] text-[#4fd1a1]/80">RICO MATRIX</div>
          </div>
        </div>
      </PanelBand>

      <PanelBand>
        <PanelHeading
          left={open ? "Window open" : "Window closed"}
          right={open ? `Closes in ${formatSpan(windowLeft)}` : formatDate(status.deadline)}
          tone={open ? "green" : "red"}
        />
        <PanelTrack
          progress={elapsed}
          marker={open && now > 0 ? Math.min(1, Math.max(0.06, elapsed)) : null}
          nodes={[
            { label: "IN", at: 0, tone: "start", title: `Opened ${formatDate(start)}` },
            ...weekMarks.map((s) => ({
              label: `D${Math.round(s / DAY_SECONDS)}`,
              at: s / span,
              tone: markTone(s),
            })),
            {
              label: `D${Math.round(span / DAY_SECONDS)}`,
              at: 1,
              tone: open ? ("pending" as const) : ("final" as const),
              title: `Closes ${formatDate(status.deadline)}`,
            },
          ]}
        />
        <div className="mt-3 flex items-center justify-between font-mono text-[12.5px] text-[#9aa0a9]">
          <span>
            DAY {Math.min(Math.ceil(span / DAY_SECONDS), Math.max(1, Math.ceil((now - start) / DAY_SECONDS)))}/
            {Math.round(span / DAY_SECONDS)}
          </span>
          <span>{Math.floor(elapsed * 100)}% elapsed</span>
        </div>
      </PanelBand>

      <PanelBand>
        {nothing ? (
          <PanelNotice tone="green">
            {status.alreadyMigrated > zero
              ? `Done — you migrated ${formatRicoAmount(status.alreadyMigrated)} RICO. Nothing left in this wallet.`
              : "This wallet holds no legacy RICO."}
          </PanelNotice>
        ) : (
          <>
            <div className="mb-2 flex items-center justify-between">
              <MicroLabel>Amount</MicroLabel>
              <span className="font-mono text-[11px] text-[#8b8f98]">
                Max <span className="text-white/85">{formatRicoAmount(status.legacyBalance)}</span>
              </span>
            </div>
            <div
              className={cx(
                "flex items-center gap-2 rounded-xl border bg-[#0b0c0f] px-3 py-2",
                typed && !valid ? "border-[#ef6b6b]/50" : "border-white/[0.08] focus-within:border-[#e8b64c]/50",
              )}
            >
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                inputMode="decimal"
                placeholder="All of it"
                className="min-w-0 flex-1 bg-transparent !font-mono text-[20px] font-bold tabular-nums text-white outline-none placeholder:text-white/25"
              />
              <span className="font-mono text-[12px] font-bold text-[#8b8f98]">RICO</span>
              <button
                type="button"
                onClick={() => setInput(formatUnits(status.legacyBalance, 18))}
                className="rounded-md bg-[#2b2415] px-2 py-1 !font-mono text-[11px] font-bold text-[#e8b64c]"
              >
                MAX
              </button>
            </div>
            {typed && !valid && (
              <p className="mt-2 font-mono text-[11.5px] text-[#ef6b6b]">
                Enter an amount up to {formatRicoAmount(status.legacyBalance)} RICO.
              </p>
            )}

            <div className="mt-3 grid grid-cols-3 gap-2">
              <PanelTile label="Receive" value={formatRicoCompact(target)} tone="green" />
              <PanelTile label="Approved" value={needsApproval ? "No" : "Yes"} tone={needsApproval ? "red" : "green"} />
              <PanelTile
                label="Reserve"
                value={formatRicoCompact(status.reserve)}
                tone={status.reserveCoversUser ? "green" : "red"}
              />
            </div>
          </>
        )}

        {reserveNotice && <div className="mt-3"><PanelNotice tone="red">{reserveNotice}</PanelNotice></div>}

        <div className="mt-4 flex flex-wrap gap-1.5">
          <PanelChip tone="green" className="!text-[10.5px]">1:1 swap</PanelChip>
          <PanelChip tone="muted" className="!text-[10.5px]">Old token burned</PanelChip>
          <PanelChip tone="dark" className="!text-[10.5px]">One transaction</PanelChip>
        </div>
      </PanelBand>

      <PanelDetails title="Swap details" open={detailsOpen} onToggle={() => setDetailsOpen((v) => !v)}>
        <PanelRow label="Old token" value={short(TOKEN_CONTRACT_ADDRESS)} />
        <PanelRow label="New token" value={short(RICO_TOKEN_V2_ADDRESS)} />
        <PanelRow label="Rate" value="1 old RICO → 1 RICO MATRIX" />
        {status.startedAt > 0 && <PanelRow label="Window opened" value={formatDateTime(status.startedAt)} />}
        <PanelRow label="Window closes" value={formatDateTime(status.deadline)} />
        <PanelRow label="Allowance" value={`${formatRicoAmount(status.legacyAllowance)} RICO`} />
        <PanelRow label="Already migrated" value={`${formatRicoAmount(status.alreadyMigrated)} RICO`} />
        <PanelRow label="Swap reserve" value={`${formatRicoAmount(status.reserve)} RICO`} />
        <p className="pt-1 text-[11.5px] leading-relaxed text-[#8b8f98]">
          Your old tokens are sent to the burn address and the same amount of the new token is released to you
          in the same transaction.
        </p>
      </PanelDetails>

      <SplitActions
        left={{
          label: needsApproval || nothing ? "Approve" : "Approved",
          onClick: () => onApproveTokens(status.legacyBalance),
          disabled: nothing || !open || wrongChain || !needsApproval || busy,
          busy: pending === "approve-token",
          hint: nothing ? "nothing to swap" : needsApproval ? "step 1" : "✓",
        }}
        right={{
          label: "Migrate",
          onClick: () => onMigrateTokens(target, migrateAll),
          // `target` is what actually gets swapped, so gate on the reserve
          // covering that rather than the wallet's whole balance — a user with
          // more legacy RICO than the reserve can still migrate part of it.
          disabled:
            nothing ||
            !open ||
            wrongChain ||
            needsApproval ||
            (typed && !valid) ||
            busy ||
            status.migrationPaused ||
            target > status.reserve,
          busy: pending === "migrate-token",
          hint: nothing
            ? undefined
            : status.migrationPaused
              ? "paused"
              : target > status.reserve
                ? "reserve too low"
                : `${migrateAll ? "all · " : ""}${formatRicoCompact(target)} RICO`,
        }}
      />
    </PanelCard>
  );
};

// ===================================================================
//                          STAKE MIGRATION
// ===================================================================

const STEPS = ["snapshot", "unstake", "migrate"] as const;

const StakeCard = ({
  status,
  wrongChain,
  pending,
  onSnapshot,
  onUnstakeLegacy,
  onApproveStake,
  onMigrateStake,
  now,
  open,
}: MigrationViewProps & { now: number; open: boolean }) => {
  const [detailsOpen, setDetailsOpen] = useState(false);
  const step = status.stakeStep;
  const busy = pending !== null;
  const zero = BigInt(0);

  if (!status.stakeLive) {
    return <PanelEmpty title="Stake migration is not open yet" body="The staking migrator has not been deployed." />;
  }
  if (step === "none") {
    return (
      <PanelEmpty
        title="No legacy stake found"
        body="This wallet has no active positions on the old staking contract."
      />
    );
  }

  const stepIndex = step === "done" ? 3 : STEPS.indexOf(step);
  const progress = step === "done" ? 1 : stepIndex / 2;
  const toneFor = (i: number): PanelTrackTone =>
    step === "done" || i < stepIndex ? "done" : i === stepIndex ? "ready" : "pending";

  const lockedCount = status.legacyPositions.filter((p) => p.locked).length;
  const covered = status.compensationEnabled && status.compensationPool > zero;
  const approvedForStake = status.legacyBalance > zero && status.stakeAllowance >= status.legacyBalance;

  // Reopening a position swaps through the token migrator, so the stake leg
  // needs the swap reserve just as much as the token leg does.
  const stakeOpen = open && !status.stakeMigrationPaused && !status.migrationPaused;
  const stakeBlocked = status.stakeMigrationPaused
    ? "Stake migration is paused by the contract owner."
    : status.reserveEmpty
      ? "Stake migration swaps your unstaked RICO through the token migrator, whose reserve is currently empty. Snapshot now if you like — but hold off unstaking until the reserve is funded, so your position is not left idle."
      : null;

  const stepCopy = [
    {
      title: "1 · Snapshot",
      done: "Positions recorded",
      now: "Record your locks first",
      next: "",
    },
    {
      title: "2 · Unstake",
      done: "Tokens released",
      now: lockedCount ? `${lockedCount} still locked — penalty applies` : "Withdraw each position",
      next: "Withdraw from old contract",
    },
    {
      title: "3 · Migrate",
      done: `${formatRicoCompact(status.newStakeTotal)} restaked`,
      now: covered ? "Penalty topped up from pool" : "Swap and reopen positions",
      next: "Reopen on original terms",
    },
  ];

  // Split-bar actions follow the step.
  const actions =
    step === "snapshot"
      ? {
          left: {
            label: "Snapshot",
            onClick: onSnapshot,
            disabled: !stakeOpen || wrongChain || busy,
            busy: pending === "snapshot",
            hint: "before unstaking",
          },
          right: { label: "Migrate", disabled: true, hint: "after unstaking" },
        }
      : step === "unstake"
        ? {
            left: {
              label: "Re-snapshot",
              onClick: onSnapshot,
              disabled: !stakeOpen || wrongChain || busy,
              busy: pending === "snapshot",
              hint: "if you staked more",
            },
            right: { label: "Migrate", disabled: true, hint: "unstake all first" },
          }
        : step === "migrate"
          ? {
              left: {
                label: approvedForStake ? "Approved" : "Approve",
                onClick: () => onApproveStake(status.legacyBalance),
                disabled: !stakeOpen || wrongChain || busy || approvedForStake,
                busy: pending === "approve-stake",
                hint: approvedForStake ? "✓" : "step 3a",
              },
              right: {
                label: "Migrate",
                onClick: () => onMigrateStake(status.legacyBalance),
                disabled: !stakeOpen || wrongChain || busy || !approvedForStake,
                busy: pending === "migrate-stake",
                hint: `${formatRicoCompact(status.legacyBalance)} RICO`,
              },
            }
          : {
              left: { label: "Done", disabled: true, hint: "stake migrated" },
              right: {
                label: "View stakes",
                onClick: () => window.location.assign("/"),
                hint: `${formatRicoCompact(status.newStakeTotal)} RICO`,
              },
            };

  return (
    <PanelCard>
      <PanelHeader
        title={
          <>
            RICO<span className="text-[#e8b64c]">·</span>STAKE
          </>
        }
        subtitle={`Old staking → new · ${step === "done" ? "migrated" : "pending"}`}
        tag={`${status.legacyPositions.length || "—"} POS`}
        accent="Original rates and lock dates kept"
        chips={
          <>
            <PanelChip tone="green">Keep rate</PanelChip>
            <PanelChip tone="dark">{Math.min(3, stepIndex + (step === "done" ? 0 : 1))}/3</PanelChip>
          </>
        }
      />

      <PanelBand>
        <div className="grid grid-cols-3 gap-3">
          <div className="min-w-0">
            <MicroLabel>Old stake</MicroLabel>
            <div className="mt-1 truncate font-mono text-[15px] font-bold tabular-nums text-white">
              {formatRicoCompact(status.legacyStakeTotal)}
            </div>
          </div>
          <div className="min-w-0">
            <MicroLabel>Karma</MicroLabel>
            <div className="mt-1 truncate font-mono text-[15px] font-bold tabular-nums text-white">
              {formatRicoCompact(status.legacyKarma)}
            </div>
          </div>
          <div className="min-w-0 text-right">
            <MicroLabel>New stake</MicroLabel>
            <div className="mt-1 truncate font-mono text-[17px] font-bold tabular-nums text-[#4fd1a1]">
              {formatRicoCompact(status.newStakeTotal)}
            </div>
          </div>
        </div>
      </PanelBand>

      <PanelBand>
        {stakeBlocked && step !== "done" && (
          <div className="mb-3">
            <PanelNotice tone="red">{stakeBlocked}</PanelNotice>
          </div>
        )}
        <PanelHeading
          left={step === "done" ? "Migrated" : `Step ${stepIndex + 1} of 3`}
          right={step === "done" ? "All positions moved" : "Order matters"}
          tone={step === "done" ? "gold" : "green"}
        />
        <PanelTrack
          progress={progress}
          nodes={[
            { label: "SNAP", at: 0, tone: toneFor(0) },
            { label: "EXIT", at: 0.5, tone: toneFor(1) },
            { label: "MOVE", at: 1, tone: step === "done" ? "final" : toneFor(2) },
          ]}
        />

        <div className="mt-4 grid grid-cols-1 gap-2 @md:grid-cols-3">
          {stepCopy.map((c, i) => {
            const tone = toneFor(i);
            return (
              <PanelTarget
                key={c.title}
                title={c.title}
                status={tone === "done" ? "DONE" : tone === "ready" ? "NOW" : "NEXT"}
                statusTone={tone === "done" ? "green" : tone === "ready" ? "gold" : "muted"}
                helper={tone === "done" ? c.done : tone === "ready" ? c.now : c.next || "—"}
              />
            );
          })}
        </div>

        {step === "snapshot" && (
          <div className="mt-3">
            <PanelNotice tone="gold">
              <b>Snapshot before you unstake.</b> Unstaking erases the records we copy across.
            </PanelNotice>
          </div>
        )}
      </PanelBand>

      {status.legacyPositions.length > 0 && (
        <PanelBand>
          <PanelHeading left="Old positions" right={`${lockedCount} locked`} tone="muted" />
          <div className="grid grid-cols-2 gap-2">
            {status.legacyPositions.map((p) => (
              <LegacyPositionTile
                key={p.index}
                position={p}
                now={now}
                canUnstake={step === "unstake" && open && !wrongChain && !busy}
                busy={pending === `unstake-${p.index}`}
                onUnstake={() => onUnstakeLegacy(p.index)}
              />
            ))}
          </div>
        </PanelBand>
      )}

      <PanelBand>
        <div className="flex flex-wrap gap-1.5">
          <PanelChip tone="green" className="!text-[10.5px]">Original rate</PanelChip>
          <PanelChip tone="gold" className="!text-[10.5px]">Lock date kept</PanelChip>
          <PanelChip tone={covered ? "green" : "muted"} className="!text-[10.5px]">
            {covered ? "Penalty covered" : "Penalty not covered"}
          </PanelChip>
        </div>
        <p className="mt-3 text-[12px] leading-relaxed text-[#8b8f98]">
          Migrated positions keep the old rates (30d 5%, 180d 35%, 365d 110%) and size bonus, and unlock on their
          original date. Rewards are claimable every 30 days; there is no early exit. New stakes use the current
          plans: 1Y 25%, 3Y 85%, 5Y 150%.
        </p>
      </PanelBand>

      <PanelDetails title="Stake details" open={detailsOpen} onToggle={() => setDetailsOpen((v) => !v)}>
        <PanelRow label="Snapshot" value={status.snapshotTaken ? "Taken" : "Not yet"} />
        <PanelRow label="Snapshot total" value={`${formatRicoAmount(status.legacyStakeTotal)} RICO`} />
        <PanelRow label="Returned to wallet" value={`${formatRicoAmount(status.legacyBalance)} RICO`} />
        <PanelRow
          label="Compensation pool"
          value={
            status.compensationEnabled ? `${formatRicoAmount(status.compensationPool, 0)} RICO` : "Disabled"
          }
        />
        <PanelRow label="Stake allowance" value={`${formatRicoAmount(status.stakeAllowance)} RICO`} />
        <PanelRow label="Carried karma" value={formatRicoAmount(status.legacyKarma, 0)} />
      </PanelDetails>

      <SplitActions left={actions.left} right={actions.right} />
    </PanelCard>
  );
};

const LegacyPositionTile = ({
  position: p,
  now,
  canUnstake,
  busy,
  onUnstake,
}: {
  position: LegacyStakePosition;
  now: number;
  canUnstake: boolean;
  busy: boolean;
  onUnstake: () => void;
}) => {
  const locked = now > 0 ? now < p.endsAt : p.locked;
  return (
    <PanelTarget
      title={`#${p.index + 1}`}
      status={locked ? "LOCKED" : "FREE"}
      statusTone={locked ? "red" : "green"}
      value={formatRicoCompact(p.amount)}
      valueTone="white"
      helper={`${planLabel(p.duration)} · ${formatApy(p.apyBps)} · ${locked ? formatMonth(p.endsAt) : "no penalty"}`}
    >
      {canUnstake && (
        <button
          type="button"
          onClick={onUnstake}
          disabled={busy}
          className={cx(
            "mt-2 w-full rounded-lg border px-2 py-1.5 !font-mono text-[11px] font-bold transition disabled:opacity-50",
            locked
              ? "border-[#ef6b6b]/30 text-[#ef6b6b] hover:bg-[#ef6b6b]/10"
              : "border-[#e8b64c]/30 text-[#e8b64c] hover:bg-[#e8b64c]/10",
          )}
        >
          {busy ? "…" : locked ? "Unstake −20%" : "Unstake"}
        </button>
      )}
    </PanelTarget>
  );
};

// ===================================================================
//                  BEFORE THE MIGRATORS ARE DEPLOYED
// ===================================================================

/**
 * The page before migration opens: what this wallet will carry across, in the
 * same cards, with the actions disabled until the contracts are live.
 */
const UpcomingView = ({
  connected,
  holdings,
  now,
}: {
  connected: boolean;
  holdings?: LegacyHoldings;
  now: number;
}) => {
  const zero = BigInt(0);
  const balance = holdings?.balance ?? zero;
  const staked = holdings?.stakedTotal ?? zero;
  const positions = holdings?.positions ?? [];
  const locked = positions.filter((p) => (now > 0 ? now < p.endsAt : p.locked)).length;

  return (
    <>
      <PanelNotice tone="gold">
        <b>Migration opens soon.</b> The swap window runs for 30 days once it starts. Nothing to do yet — here is
        what will carry across from this wallet.
      </PanelNotice>

      {!connected ? (
        <PanelEmpty title="Connect your wallet" body="We will show your old RICO balance and staked positions." />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
            <PanelTile label="Old RICO" value={formatRicoAmount(balance)} sub="swaps 1:1" />
            <PanelTile label="You will get" value={formatRicoAmount(balance)} tone="green" sub="RICO MATRIX" />
            <PanelTile label="Old stake" value={formatRicoAmount(staked)} sub={`${positions.length} positions`} />
            <PanelTile label="Window" value="Not open" tone="gold" sub="30 days once live" />
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 lg:items-start">
            <PanelCard>
              <PanelHeader
                title={
                  <>
                    RICO<span className="text-[#e8b64c]">·</span>SWAP
                  </>
                }
                subtitle="Legacy → RICO Matrix · opens soon"
                tag="1:1"
                chips={<PanelChip tone="gold">Soon</PanelChip>}
              />
              <PanelBand>
                <div className="grid grid-cols-[1fr_auto_1.2fr] gap-3">
                  <div className="min-w-0">
                    <MicroLabel>You hold</MicroLabel>
                    <div className="mt-1 truncate font-mono text-[15px] font-bold tabular-nums text-white">
                      {formatRicoCompact(balance)}
                    </div>
                  </div>
                  <div className="text-center">
                    <MicroLabel>Rate</MicroLabel>
                    <div className="mt-1 font-mono text-[15px] font-bold text-white">1:1</div>
                  </div>
                  <div className="min-w-0 text-right">
                    <MicroLabel>You get</MicroLabel>
                    <div className="mt-1 truncate font-mono text-[17px] font-bold tabular-nums text-[#4fd1a1]">
                      +{formatRicoCompact(balance)}
                    </div>
                  </div>
                </div>
              </PanelBand>
              <PanelBand>
                <div className="flex flex-wrap gap-1.5">
                  <PanelChip tone="green" className="!text-[10.5px]">1:1 swap</PanelChip>
                  <PanelChip tone="muted" className="!text-[10.5px]">Old token burned</PanelChip>
                  <PanelChip tone="dark" className="!text-[10.5px]">30-day window</PanelChip>
                </div>
              </PanelBand>
              <SplitActions
                left={{ label: "Approve", disabled: true, hint: "when migration opens" }}
                right={{ label: "Migrate", disabled: true, hint: `${formatRicoCompact(balance)} RICO` }}
              />
            </PanelCard>

            <PanelCard>
              <PanelHeader
                title={
                  <>
                    RICO<span className="text-[#e8b64c]">·</span>STAKE
                  </>
                }
                subtitle="Old staking → new · opens soon"
                tag={`${positions.length} POS`}
                accent="Original rates and lock dates kept"
                chips={<PanelChip tone="green">Keep rate</PanelChip>}
              />
              <PanelBand>
                <PanelHeading left="Old positions" right={`${locked} locked`} tone="muted" />
                {holdings?.loading ? (
                  <p className="py-6 text-center text-[13px] text-[#8b8f98]">Reading your positions…</p>
                ) : positions.length === 0 ? (
                  <p className="py-6 text-center text-[13px] text-[#8b8f98]">
                    No active positions on the old staking contract.
                  </p>
                ) : (
                  <div className="grid grid-cols-2 gap-2">
                    {positions.map((p) => (
                      <LegacyPositionTile
                        key={p.index}
                        position={p}
                        now={now}
                        canUnstake={false}
                        busy={false}
                        onUnstake={() => undefined}
                      />
                    ))}
                  </div>
                )}
                <p className="mt-3 text-[12px] leading-relaxed text-[#8b8f98]">
                  When migration opens: snapshot your positions, unstake them from the old contract, then migrate.
                  They reopen with their original start dates and rates. Keep staking as normal until then.
                </p>
              </PanelBand>
              <SplitActions
                left={{ label: "Snapshot", disabled: true, hint: "when migration opens" }}
                right={{ label: "Migrate", disabled: true, hint: `${formatRicoCompact(staked)} RICO` }}
              />
            </PanelCard>
          </div>
        </>
      )}
    </>
  );
};
