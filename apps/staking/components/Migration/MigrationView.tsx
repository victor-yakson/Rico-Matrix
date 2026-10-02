"use client";

import { useMemo, useState } from "react";
import { formatUnits, parseUnits } from "viem";
import {
  MicroLabel,
  PanelBand,
  PanelCard,
  PanelDetails,
  PanelEmpty,
  PanelNotice,
  PanelPageHeading,
  PanelRow,
  PanelTabs,
  PanelTarget,
  PanelTile,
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
  type ChapterGate,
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
  /**
   * Chapter requirement. Migration is withheld until the reader unlocks a
   * further chapter on either track. UI-only — the contracts know nothing
   * about chapters — so it shapes the journey rather than enforcing it.
   */
  gate?: ChapterGate;
};

type Tab = "swap" | "stake";

const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;


/**
 * The one thing to do next, in order of what actually blocks progress.
 *
 * The flow spans two cards and up to five transactions, and users read it as
 * broken whenever a button is disabled for a reason stated somewhere else on
 * the page. This says the next move in one line, at the top, always.
 */
const nextStep = (
  status: Omit<MigrationStatus, "refetch">,
  open: boolean,
  wrongChain: boolean,
): { title: string; body: string; tone: "gold" | "green" | "red" } | null => {
  if (wrongChain) {
    return { tone: "red", title: "Switch to BNB Smart Chain", body: "Your wallet is on another network." };
  }
  if (!open) {
    return { tone: "red", title: "Migration has closed", body: "Legacy RICO can no longer be swapped here." };
  }
  if (status.migrationPaused) {
    return { tone: "red", title: "Migration is paused", body: "Swaps are temporarily stopped. Nothing is at risk." };
  }

  const step = status.stakeStep;

  if (step === "snapshot") {
    return {
      tone: "gold",
      title: "Start with Snapshot",
      body: "It records your positions' rates and dates. Unstaking before this loses them.",
    };
  }
  if (step === "unstake") {
    return {
      tone: "gold",
      title: "Unstake your positions",
      body: `Withdraw them from the old contract so the RICO returns to your wallet. You need ${formatRicoAmount(
        status.stakeShortfall,
      )} RICO more.`,
    };
  }
  if (step === "migrate") {
    return {
      tone: "gold",
      title: "Reopen your stake",
      body: "Approve, then Migrate. Your positions reopen with their original rate and unlock date.",
    };
  }
  if (status.hasTokensToMigrate) {
    return status.reserveEmpty
      ? { tone: "red", title: "Waiting on the swap reserve", body: "Migration is open but not yet funded. Your RICO stays in your wallet." }
      : { tone: "gold", title: "Swap your RICO", body: "Approve once, then Migrate. One for one into the new token." };
  }
  if (status.alreadyMigrated > BigInt(0) || step === "done") {
    return { tone: "green", title: "You are all moved across", body: "Nothing left to do in this wallet." };
  }
  return null;
};

/**
 * The migration page. Presentational, so it can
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

  // Held back before the first step rather than at the last: a user who
  // unstakes and only then discovers they cannot migrate has taken the
  // legacy exit charge for nothing.
  const gate = props.gate;
  const gated = Boolean(gate?.active && !gate.passed && !gate.loading);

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

      {gated && gate && (
        <PanelNotice tone="gold">
          <b>Unlock your next chapter to migrate.</b> You are on{" "}
          <span className="font-mono">X3 chapter {gate.current[0]}</span> and{" "}
          <span className="font-mono">X6 chapter {gate.current[1]}</span>. Move up to{" "}
          <span className="font-mono text-[#e8b64c]">
            {gate.nextX3 !== null ? `X3 chapter ${gate.nextX3}` : "the next X6 chapter"}
          </span>
          {gate.nextX3 !== null && gate.nextX6 !== null ? " or " : ""}
          {gate.nextX6 !== null && gate.nextX3 !== null ? (
            <span className="font-mono text-[#e8b64c]">X6 chapter {gate.nextX6}</span>
          ) : null}{" "}
          on the main app, then come back — migration opens straight away.
        </PanelNotice>
      )}

      {(() => {
        const next = nextStep(status, open, wrongChain);
        return next ? (
          <PanelNotice tone={next.tone}>
            <b>{next.title}.</b> {next.body}
          </PanelNotice>
        ) : null;
      })()}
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
          <SwapCard {...props} now={now} open={open && !gated} windowLeft={windowLeft} />
        </div>
        <div className={cx("min-w-0", tab !== "stake" && "hidden lg:block")}>
          <StakeCard {...props} now={now} open={open && !gated} />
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

/**
 * Days / hours / minutes / seconds to the close. Driven by the page's
 * one-second clock, so it ticks without a timer of its own. Renders dashes
 * until the clock is ready, since server render has no time.
 */
const Countdown = ({ secondsLeft, live }: { secondsLeft: number; live: boolean }) => {
  const s = Math.max(0, Math.floor(secondsLeft));
  const parts = [
    { value: Math.floor(s / DAY_SECONDS), label: "days" },
    { value: Math.floor((s % DAY_SECONDS) / 3600), label: "hrs" },
    { value: Math.floor((s % 3600) / 60), label: "min" },
    { value: s % 60, label: "sec" },
  ];

  return (
    <div className="mt-3 grid grid-cols-4 gap-2">
      {parts.map((p) => (
        <div
          key={p.label}
          className="rounded-xl border border-white/[0.07] bg-[#0b0c0f] px-2 py-2 text-center"
        >
          <div
            className={cx(
              "!font-mono text-[20px] font-bold leading-none tabular-nums",
              live ? "text-[#e8b64c]" : "text-white/35",
            )}
          >
            {live ? String(p.value).padStart(2, "0") : "--"}
          </div>
          <div className="mt-1 !font-mono text-[10px] uppercase tracking-[0.12em] text-[#8b8f98]">{p.label}</div>
        </div>
      ))}
    </div>
  );
};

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
  // Anything a pending stake migration still needs is off-limits here: the
  // two legs share one balance, and spending it on the swap would leave the
  // stake migration unfinishable with its positions already unstaked.
  const spendable = status.swappableBalance;
  const valid = amount !== null && amount > zero && amount <= spendable;
  const target = typed ? (valid ? amount! : zero) : spendable;
  const migrateAll = !typed || target === status.legacyBalance;
  const needsApproval = target > zero && status.legacyAllowance < target;
  const busy = pending !== null;

  // How far through the 30-day window we are, for the countdown bar.
  const start = status.startedAt || status.deadline - 30 * DAY_SECONDS;
  const span = Math.max(1, status.deadline - start);
  const elapsed = now > 0 ? Math.min(1, Math.max(0, (now - start) / span)) : 0;

  const nothing = !status.hasTokensToMigrate;

  // Nothing in the wallet, but RICO still sitting in the old staking contract.
  // Without saying so, the swap card reads as broken mid-flow: the balance
  // only lands here once those positions are unstaked.
  const stillStaked = nothing && status.legacyPositions.length > 0;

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
      {/* Read as an exchange form, not a position card: what you hold, what
          you get, how long you have. */}
      <div className="px-4 pt-5 pb-4 sm:px-5">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="!font-mono text-[15px] font-bold tracking-tight text-white">Swap your RICO</h2>
          <span className={cx("!font-mono text-[11px]", open ? "text-[#4fd1a1]" : "text-[#ef6b6b]")}>
            {open ? "Open" : "Closed"}
          </span>
        </div>

        <div className="mt-4 flex flex-wrap items-baseline gap-x-2 gap-y-1">
          {/* The swappable figure, not the wallet total: anything reserved for
              a stake migration is not on offer here. */}
          <span className="!font-mono text-[30px] font-bold leading-none tabular-nums text-white">
            {formatRicoCompact(spendable)}
          </span>
          <span className="text-[13px] text-[#8b8f98]">old RICO becomes</span>
          <span className="!font-mono text-[30px] font-bold leading-none tabular-nums text-[#4fd1a1]">
            {formatRicoCompact(spendable)}
          </span>
          <span className="!font-mono text-[13px] font-bold text-[#4fd1a1]/80">RICO MATRIX</span>
        </div>

        <p className="mt-2 text-[12.5px] leading-relaxed text-[#8b8f98]">
          One for one. Your old tokens are burned and the new token is released to you in the same transaction.
        </p>
      </div>

      <PanelBand>
        <div className="flex items-baseline justify-between text-[12.5px]">
          <span className="text-[#8b8f98]">
            {open ? "Migration closes" : "Migration closed"} {formatDateTime(status.deadline)}
          </span>
          {!open && <span className="!font-mono text-[#ef6b6b]">ended</span>}
        </div>

        <Countdown secondsLeft={windowLeft} live={open && now > 0} />

        <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.07]">
          <div
            className={cx("h-full rounded-full transition-[width] duration-500", open ? "bg-[#e8b64c]" : "bg-[#ef6b6b]")}
            style={{ width: `${Math.max(2, Math.min(100, elapsed * 100))}%` }}
          />
        </div>
        <p className="mt-2 text-[11.5px] text-[#8b8f98]">
          Opened {formatDate(start)} · day{" "}
          {Math.min(Math.ceil(span / DAY_SECONDS), Math.max(1, Math.ceil((now - start) / DAY_SECONDS)))} of{" "}
          {Math.round(span / DAY_SECONDS)}
        </p>
      </PanelBand>

      <PanelBand>
        {nothing ? (
          stillStaked ? (
            <PanelNotice tone="gold">
              <b>Your RICO is still staked.</b> {status.legacyPositions.length}{" "}
              {status.legacyPositions.length === 1 ? "position is" : "positions are"} still open on the old staking
              contract. Unstake {status.legacyPositions.length === 1 ? "it" : "them"} in the stake panel and the RICO
              lands in this wallet, ready to swap here.
              {status.alreadyMigrated > zero &&
                ` You have already swapped ${formatRicoAmount(status.alreadyMigrated)} RICO.`}
            </PanelNotice>
          ) : (
            <PanelNotice tone="green">
              {status.alreadyMigrated > zero
                ? `Done — you migrated ${formatRicoAmount(status.alreadyMigrated)} RICO. Nothing left in this wallet.`
                : "This wallet holds no legacy RICO."}
            </PanelNotice>
          )
        ) : (
          <>
            <div className="mb-2 flex items-center justify-between">
              <MicroLabel>Amount</MicroLabel>
              <span className="font-mono text-[11px] text-[#8b8f98]">
                Max <span className="text-white/85">{formatRicoAmount(spendable)}</span>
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
                onClick={() => setInput(formatUnits(spendable, 18))}
                className="rounded-md bg-[#2b2415] px-2 py-1 !font-mono text-[11px] font-bold text-[#e8b64c]"
              >
                MAX
              </button>
            </div>
            {typed && !valid && (
              <p className="mt-2 font-mono text-[11.5px] text-[#ef6b6b]">
                Enter an amount up to {formatRicoAmount(spendable)} RICO.
              </p>
            )}

            <div className="mt-4 space-y-px">
              <PanelRow label="You will receive" value={`${formatRicoAmount(target)} RICO MATRIX`} />
              <PanelRow
                label="Approved to swap"
                value={
                  <span className={needsApproval ? "text-[#e8b64c]" : "text-[#4fd1a1]"}>
                    {needsApproval ? "Not yet" : "Yes"}
                  </span>
                }
              />
              <PanelRow
                label="Available in the reserve"
                value={
                  <span className={status.reserveCoversUser ? "text-[#4fd1a1]" : "text-[#ef6b6b]"}>
                    {formatRicoAmount(status.reserve)} RICO
                  </span>
                }
              />
            </div>
          </>
        )}

        {status.reservedForStake > zero && (
          <div className="mt-4">
            <PanelNotice tone="gold">
              <b>{formatRicoAmount(status.reservedForStake)} RICO is held for your stake migration.</b> Both steps
              draw on the same balance, so swapping it here would leave your staked positions unable to move — and
              they are already unstaked. Finish the stake migration first; anything left over can be swapped after.
            </PanelNotice>
          </div>
        )}
        {reserveNotice && <div className="mt-4"><PanelNotice tone="red">{reserveNotice}</PanelNotice></div>}
      </PanelBand>

      <PanelDetails title="Swap details" open={detailsOpen} onToggle={() => setDetailsOpen((v) => !v)}>
        <PanelRow label="Old token" value={short(TOKEN_CONTRACT_ADDRESS)} />
        <PanelRow label="New token" value={short(RICO_TOKEN_V2_ADDRESS)} />
        <PanelRow label="Rate" value="1 old RICO → 1 RICO MATRIX" />
        {status.startedAt > 0 && <PanelRow label="Window opened" value={formatDateTime(status.startedAt)} />}
        <PanelRow label="Migration closes" value={formatDateTime(status.deadline)} />
        {status.closesEarly && (
          <PanelRow label="Closing method" value="Migrator paused on the closing date" />
        )}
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
          hint: stillStaked ? "unstake first" : nothing ? "nothing to swap" : needsApproval ? "step 1" : "✓",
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
          hint: stillStaked
            ? "after you unstake"
            : nothing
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
      now: lockedCount && !covered
        ? `${lockedCount} still locked — penalty applies`
        : "Withdraw each position",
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
            // The contract accepts a migration once the wallet holds at least
            // minimumLegacyReturn (snapshot less the 20% penalty ceiling) —
            // not only when every position is closed. Gate on that, so a user
            // who already has enough back is not blocked by a leftover
            // position the contract would not object to.
            right: status.canMigrateStake
              ? {
                  label: "Migrate",
                  onClick: () => onMigrateStake(status.legacyBalance),
                  disabled: !stakeOpen || wrongChain || busy || !approvedForStake,
                  busy: pending === "migrate-stake",
                  hint: approvedForStake
                    ? `${formatRicoCompact(status.legacyBalance)} RICO`
                    : "approve first",
                }
              : {
                  label: "Migrate",
                  disabled: true,
                  hint: `need ${formatRicoCompact(status.stakeShortfall)} more`,
                },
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
      <div className="px-4 pt-5 pb-4 sm:px-5">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="!font-mono text-[15px] font-bold tracking-tight text-white">Move your staked RICO</h2>
          <span className={cx("!font-mono text-[11px]", step === "done" ? "text-[#4fd1a1]" : "text-[#8b8f98]")}>
            {step === "done" ? "Migrated" : `Step ${stepIndex + 1} of 3`}
          </span>
        </div>
        <p className="mt-2 text-[12.5px] leading-relaxed text-[#8b8f98]">
          Your {status.legacyPositions.length || "old"}{" "}
          {status.legacyPositions.length === 1 ? "position carries" : "positions carry"} across to the new staking
          contract keeping their original rate and lock date.
        </p>
      </div>

      <PanelBand>
        <MicroLabel className="mb-3">Your stake</MicroLabel>
        <PanelRow label="On the old contract" value={`${formatRicoAmount(status.legacyStakeTotal)} RICO`} />
        <PanelRow label="Karma earned" value={formatRicoAmount(status.legacyKarma)} />
        <PanelRow
          label="Moved across so far"
          value={
            <span className={status.newStakeTotal > zero ? "text-[#4fd1a1]" : undefined}>
              {formatRicoAmount(status.newStakeTotal)} RICO
            </span>
          }
        />
      </PanelBand>

      <PanelBand>
        {stakeBlocked && step !== "done" && (
          <div className="mb-3">
            <PanelNotice tone="red">{stakeBlocked}</PanelNotice>
          </div>
        )}
        <MicroLabel className="mb-1">
          {step === "done" ? "All positions moved" : "Three steps, in this order"}
        </MicroLabel>
        <ol className="space-y-px">
          {stepCopy.map((c, i) => {
            const tone = toneFor(i);
            const done = tone === "done";
            const nowStep = tone === "ready";
            return (
              <li
                key={c.title}
                className="flex items-start gap-3 border-b border-white/[0.04] py-3 last:border-0"
              >
                <span
                  className={cx(
                    "mt-px flex h-5 w-5 shrink-0 items-center justify-center rounded-full !font-mono text-[10.5px] font-bold",
                    done
                      ? "bg-[#4fd1a1]/15 text-[#4fd1a1]"
                      : nowStep
                        ? "bg-[#e8b64c]/15 text-[#e8b64c]"
                        : "bg-white/[0.06] text-white/35",
                  )}
                >
                  {done ? "✓" : i + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <div className={cx("text-[12.5px]", done || nowStep ? "text-white/90" : "text-white/45")}>
                    {/* Titles arrive as "1 · Snapshot"; the number is the marker now. */}
                    {c.title.replace(/^\d+\s*·\s*/, "")}
                  </div>
                  <div className="mt-0.5 text-[11.5px] leading-relaxed text-[#8b8f98]">
                    {done ? c.done : nowStep ? c.now : c.next || "—"}
                  </div>
                </div>
                {nowStep && (
                  <span className="shrink-0 !font-mono text-[10.5px] font-bold text-[#e8b64c]">NOW</span>
                )}
              </li>
            );
          })}
        </ol>

        {step === "unstake" && status.stakeShortfall > zero && (
          <div className="mt-3">
            <PanelNotice tone="gold">
              <b>Unstake before you can migrate.</b> Bring{" "}
              <span className="font-mono">{formatRicoAmount(status.stakeMinimumReturn)} RICO</span> back to this
              wallet and it reopens as{" "}
              <span className="font-mono text-[#4fd1a1]">{formatRicoAmount(status.stakeWouldCredit)} RICO</span>{" "}
              staked — the old contract's early-exit charge is added back
              {status.stakePoolCovers ? " in full" : " as far as the pool reaches"}. You hold{" "}
              <span className="font-mono">{formatRicoAmount(status.legacyBalance)}</span>, so{" "}
              <span className="font-mono">{formatRicoAmount(status.stakeShortfall)} RICO</span> still has to come out
              of the positions below.
            </PanelNotice>
          </div>
        )}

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
          <div className="mb-3 flex items-baseline justify-between">
            <MicroLabel>Your old positions</MicroLabel>
            <span className="!font-mono text-[11px] text-[#8b8f98]">{lockedCount} still locked</span>
          </div>
          <ul className="space-y-px">
            {status.legacyPositions.map((p) => (
              <LegacyPositionTile
                key={p.index}
                position={p}
                now={now}
                canUnstake={step === "unstake" && open && !wrongChain && !busy}
                covered={covered}
                busy={pending === `unstake-${p.index}`}
                onUnstake={() => onUnstakeLegacy(p.index)}
              />
            ))}
          </ul>
        </PanelBand>
      )}

      <PanelBand>
        <MicroLabel className="mb-3">What carries across</MicroLabel>
        <PanelRow label="Your rate" value="Unchanged (30d 5% · 180d 35% · 365d 110%)" />
        <PanelRow label="Your unlock date" value="Unchanged" />
        {status.stakeWouldCredit > zero && (
          <PanelRow
            label="Reopens as"
            value={
              <span className="text-[#4fd1a1]">{formatRicoAmount(status.stakeWouldCredit)} RICO</span>
            }
          />
        )}
        <PanelRow
          label="Early-exit penalty"
          value={
            <span className={covered ? "text-[#4fd1a1]" : "text-[#ef6b6b]"}>
              {status.stakePoolCovers ? "Added back in full" : covered ? "Partly covered" : "Not covered"}
            </span>
          }
        />
        <p className="pt-3 text-[12px] leading-relaxed text-[#8b8f98]">
          Your size bonus carries across too. Rewards are claimable every 30 days and there is no early exit. Any
          new stake you open uses the current plans: 1 year 25%, 3 years 85%, 5 years 150%.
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
  covered = false,
}: {
  position: LegacyStakePosition;
  now: number;
  canUnstake: boolean;
  busy: boolean;
  onUnstake: () => void;
  /** The compensation pool refunds the legacy early-exit charge on migrate. */
  covered?: boolean;
}) => {
  const locked = now > 0 ? now < p.endsAt : p.locked;
  return (
    <li className="flex items-center justify-between gap-3 border-b border-white/[0.04] py-3 last:border-0">
      <div className="min-w-0">
        <div className="!font-mono text-[13px] font-bold tabular-nums text-white">
          {formatRicoAmount(p.amount)} <span className="text-[11px] font-medium text-[#8b8f98]">RICO</span>
        </div>
        <div className="mt-0.5 text-[11.5px] text-[#8b8f98]">
          {planLabel(p.duration)} at {formatApy(p.apyBps)} ·{" "}
          {locked ? `unlocks ${formatMonth(p.endsAt)}` : "unlocked"}
        </div>
      </div>
      {canUnstake ? (
        <button
          type="button"
          onClick={onUnstake}
          disabled={busy}
          className={cx(
            "shrink-0 rounded-lg border px-3 py-1.5 !font-mono text-[11px] font-bold transition disabled:opacity-50",
            locked
              ? "border-[#ef6b6b]/30 text-[#ef6b6b] hover:bg-[#ef6b6b]/10"
              : "border-[#e8b64c]/30 text-[#e8b64c] hover:bg-[#e8b64c]/10",
          )}
        >
          {busy ? "…" : locked && !covered ? "Unstake −20%" : "Unstake"}
        </button>
      ) : (
        <span
          className={cx("shrink-0 !font-mono text-[11px]", locked ? "text-[#ef6b6b]" : "text-[#4fd1a1]")}
        >
          {locked ? "Locked" : "Unlocked"}
        </span>
      )}
    </li>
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
              <div className="px-4 pt-5 pb-4 sm:px-5">
                <div className="flex items-baseline justify-between gap-3">
                  <h2 className="!font-mono text-[15px] font-bold tracking-tight text-white">Swap your RICO</h2>
                  <span className="!font-mono text-[11px] text-[#e8b64c]">Opens soon</span>
                </div>
                <div className="mt-4 flex flex-wrap items-baseline gap-x-2 gap-y-1">
                  <span className="!font-mono text-[30px] font-bold leading-none tabular-nums text-white">
                    {formatRicoCompact(balance)}
                  </span>
                  <span className="text-[13px] text-[#8b8f98]">old RICO becomes</span>
                  <span className="!font-mono text-[30px] font-bold leading-none tabular-nums text-[#4fd1a1]">
                    {formatRicoCompact(balance)}
                  </span>
                  <span className="!font-mono text-[13px] font-bold text-[#4fd1a1]/80">RICO MATRIX</span>
                </div>
                <p className="mt-2 text-[12.5px] leading-relaxed text-[#8b8f98]">
                  One for one. Your old tokens are burned as the new token is released. The window will stay open
                  for 30 days once it starts.
                </p>
              </div>
              <SplitActions
                left={{ label: "Approve", disabled: true, hint: "when migration opens" }}
                right={{ label: "Migrate", disabled: true, hint: `${formatRicoCompact(balance)} RICO` }}
              />
            </PanelCard>

            <PanelCard>
              <div className="px-4 pt-5 pb-4 sm:px-5">
                <div className="flex items-baseline justify-between gap-3">
                  <h2 className="!font-mono text-[15px] font-bold tracking-tight text-white">
                    Move your staked RICO
                  </h2>
                  <span className="!font-mono text-[11px] text-[#e8b64c]">Opens soon</span>
                </div>
                <p className="mt-2 text-[12.5px] leading-relaxed text-[#8b8f98]">
                  Your positions will carry across to the new staking contract keeping their original rate and
                  unlock date.
                </p>
              </div>
              <PanelBand>
                <div className="mb-3 flex items-baseline justify-between">
                  <MicroLabel>Your old positions</MicroLabel>
                  <span className="!font-mono text-[11px] text-[#8b8f98]">{locked} still locked</span>
                </div>
                {holdings?.loading ? (
                  <p className="py-6 text-center text-[13px] text-[#8b8f98]">Reading your positions…</p>
                ) : positions.length === 0 ? (
                  <p className="py-6 text-center text-[13px] text-[#8b8f98]">
                    No active positions on the old staking contract.
                  </p>
                ) : (
                  <ul className="space-y-px">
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
                  </ul>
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
