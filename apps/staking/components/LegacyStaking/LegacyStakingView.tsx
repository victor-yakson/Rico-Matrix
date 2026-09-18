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
  ClockIcon,
  ShieldIcon,
  cx,
  useNowSeconds,
  type PanelTrackTone,
} from "@rico-matrix/ui";
import type { ReaderSummary } from "@rico-matrix/contracts";

import {
  formatDate,
  formatDateTime,
  formatMonth,
  formatRicoAmount,
  formatRicoCompact,
  formatSpan,
  positionTag,
} from "../Staking/stakingMath";
import {
  LEGACY_PLANS,
  legacySizeBonus,
  legacyTermReward,
  type LegacyAction,
  type LegacyPosition,
} from "./useLegacyStaking";

const DAY = 86_400;

export type LegacyStakingViewProps = {
  connected: boolean;
  wrongChain: boolean;
  pending: LegacyAction | null;
  positions: LegacyPosition[];
  positionsLoading: boolean;
  isOwner: boolean;
  owner?: string;
  paused: boolean;
  minStakeHolder: bigint;
  totalStaked: bigint;
  totalBurned: bigint;
  totalPenaltyDistributed: bigint;
  contractBalance: bigint;
  stakedByUser: bigint;
  karma: bigint;
  balance: bigint;
  allowance: bigint;
  reader: ReaderSummary;
  /** Where the migration flow lives, when it is open. */
  migrateHref?: string;
  onRefresh: () => void;
  onApprove: () => void;
  onStake: (amount: bigint, days: number) => void;
  onUnstake: (index: number) => void;
  onRestake: (index: number, days: number) => void;
  ownerActions: {
    fundRewardPool: (amount: bigint) => void;
    setPaused: (paused: boolean) => void;
    recoverToken: (token: `0x${string}`, amount: bigint) => void;
    transferOwnership: (to: `0x${string}`) => void;
    renounceOwnership: () => void;
  };
};

type Tab = "active" | "closed";

/**
 * The staking page in the position-card design, against the **current**
 * staking contract (30D 5% · 180D 35% · 365D 110%). Replaced by the
 * RicoStakingV2 dashboard once that contract is deployed.
 */
export const LegacyStakingView = (props: LegacyStakingViewProps) => {
  const { connected, positions, positionsLoading, reader } = props;
  const now = useNowSeconds();
  const [tab, setTab] = useState<Tab>("active");

  const active = positions.filter((p) => p.isActive);
  const closed = positions.filter((p) => !p.isActive);
  const shown = tab === "active" ? active : closed;
  const pendingTotal = active.reduce((s, p) => s + p.pendingReward, BigInt(0));

  const ricoShould = BigInt(reader.ricoShouldHave || "0");
  const ricoSent = BigInt(reader.ricoSent || "0");

  return (
    <div className="mx-auto w-full max-w-7xl space-y-5">
      <PanelPageHeading kicker="Rico Staking" title="Lock RICO, earn a fixed APY">
        30 days 5% · 180 days 35% · 365 days 110%, plus a size bonus on larger stakes.
      </PanelPageHeading>

      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        <PanelTile label="Wallet RICO" value={formatRicoAmount(props.balance)} sub={`allowance ${formatRicoCompact(props.allowance)}`} />
        <PanelTile label="Your staked" value={formatRicoAmount(props.stakedByUser)} tone="gold" sub={`karma ${formatRicoCompact(props.karma)}`} />
        <PanelTile
          label="Pending rewards"
          value={formatRicoAmount(pendingTotal, 4)}
          tone="green"
          sub={`${active.length} active position${active.length === 1 ? "" : "s"}`}
        />
        <PanelTile
          label="Contract holds"
          value={formatRicoCompact(props.contractBalance)}
          sub={`${formatRicoCompact(props.totalStaked)} staked`}
        />
      </div>

      {props.migrateHref && (
        <PanelNotice tone="gold">
          <span className="flex flex-wrap items-center justify-between gap-3">
            <span>
              <b>New staking is coming:</b> 1 year 25%, 3 years 85%, 5 years 150% APY. Your current positions can be
              carried across with their original rates and dates.
            </span>
            <a
              href={props.migrateHref}
              className="rounded-lg bg-[#e8b64c] px-3 py-1.5 font-mono text-[12px] font-bold text-[#1a1405]"
            >
              Migration →
            </a>
          </span>
        </PanelNotice>
      )}
      {props.paused && <PanelNotice tone="red">The staking contract is paused by its owner.</PanelNotice>}
      {connected && props.wrongChain && (
        <PanelNotice tone="red">Switch your wallet to BNB Smart Chain to stake, unstake or restake.</PanelNotice>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)] lg:items-start">
        <div className="min-w-0 space-y-5 lg:sticky lg:top-24">
          <LegacyTicket {...props} now={now} />
          {reader.exists && ricoShould > BigInt(0) && (
            <PanelCard>
              <PanelHeader
                badge="HB"
                title="MATRIX·RICO"
                subtitle="Earned through the Hub"
                chips={
                  <PanelChip tone="green">
                    {Math.min(100, Number((ricoSent * BigInt(100)) / ricoShould))}%
                  </PanelChip>
                }
              />
              <PanelBand>
                <div className="grid grid-cols-3 gap-2">
                  <PanelTile label="Earned" value={formatRicoCompact(ricoShould)} />
                  <PanelTile label="Sent" value={formatRicoCompact(ricoSent)} tone="green" />
                  <PanelTile
                    label="Pending"
                    value={formatRicoCompact(ricoShould > ricoSent ? ricoShould - ricoSent : BigInt(0))}
                    tone="gold"
                  />
                </div>
                <p className="mt-3 text-[11.5px] text-[#8b8f98]">
                  Chapters unlocked: track 1 · {reader.track1Unlocked}/12, track 2 · {reader.track2Unlocked}/12
                </p>
              </PanelBand>
            </PanelCard>
          )}
        </div>

        <div className="min-w-0 space-y-4">
          <PanelTabs<Tab>
            value={tab}
            onChange={setTab}
            tabs={[
              { id: "active", label: "Active", icon: <ShieldIcon />, count: active.length },
              { id: "closed", label: "Closed", icon: <ClockIcon />, count: closed.length },
            ]}
          />

          {!connected ? (
            <PanelEmpty title="Connect your wallet" body="Your staking positions will appear here." />
          ) : shown.length === 0 ? (
            <PanelEmpty
              title={positionsLoading ? "Loading positions…" : tab === "active" ? "No active positions" : "No closed positions"}
              body={tab === "active" ? "Pick a plan and stake to open your first position." : undefined}
            />
          ) : (
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
              {shown.map((p) => (
                <LegacyPositionCard key={p.index} position={p} now={now} {...props} />
              ))}
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="button"
              onClick={props.onRefresh}
              disabled={positionsLoading}
              className="rounded-lg border border-white/10 px-3 py-1.5 !font-mono text-[11.5px] font-bold text-white/80 hover:border-[#e8b64c]/40 disabled:opacity-50"
            >
              {positionsLoading ? "Refreshing…" : "Refresh"}
            </button>
          </div>

          <PanelCard>
            <PanelHeader badge="RC" title="PROTOCOL" subtitle="Current staking contract" />
            <PanelBand>
              <div className="grid grid-cols-2 gap-2 @lg:grid-cols-4">
                <PanelTile label="Total staked" value={formatRicoCompact(props.totalStaked)} />
                <PanelTile label="Burned" value={formatRicoCompact(props.totalBurned)} tone="red" />
                <PanelTile label="Penalty shared" value={formatRicoCompact(props.totalPenaltyDistributed)} tone="green" />
                <PanelTile label="Min. holder" value={formatRicoCompact(props.minStakeHolder)} />
              </div>
            </PanelBand>
          </PanelCard>

          {props.isOwner && <OwnerCard {...props} />}
        </div>
      </div>
    </div>
  );
};

// ===================================================================
//                            NEW STAKE
// ===================================================================

const LegacyTicket = ({
  connected,
  wrongChain,
  paused,
  pending,
  balance,
  allowance,
  onApprove,
  onStake,
  now,
}: LegacyStakingViewProps & { now: number }) => {
  const [days, setDays] = useState<number>(365);
  const [input, setInput] = useState("");
  const plan = LEGACY_PLANS.find((p) => p.days === days) ?? LEGACY_PLANS[2];

  const amount = useMemo(() => {
    if (!input.trim()) return null;
    try {
      return parseUnits(input.trim(), 18);
    } catch {
      return null;
    }
  }, [input]);

  const zero = BigInt(0);
  const hasAmount = amount !== null && amount > zero;
  const error = !connected
    ? null
    : input.trim() && amount === null
      ? "Enter a valid amount."
      : hasAmount && amount! > balance
        ? "More than your wallet balance."
        : null;
  const needsApproval = hasAmount && allowance < amount!;
  const blocked = !connected || wrongChain || paused || !hasAmount || Boolean(error) || pending !== null;

  const reward = hasAmount ? legacyTermReward(amount!, plan.apyPercent, plan.days * DAY) : zero;
  const bonus = hasAmount ? legacySizeBonus(amount!) : zero;

  return (
    <PanelCard>
      <PanelHeader
        title="NEW STAKE"
        subtitle="RICO stake · fixed term"
        chips={
          <>
            <PanelChip tone="green">{plan.apyPercent}%</PanelChip>
            <PanelChip tone="dark">{plan.days}D</PanelChip>
          </>
        }
      />

      <PanelBand>
        <MicroLabel className="mb-2">Plan</MicroLabel>
        <div className="grid grid-cols-3 gap-1.5 rounded-2xl border border-white/[0.08] bg-[#0b0c0f] p-1.5">
          {LEGACY_PLANS.map((p) => {
            const on = p.days === days;
            return (
              <button
                key={p.days}
                type="button"
                onClick={() => setDays(p.days)}
                className={cx(
                  "rounded-xl px-2 py-2.5 text-center transition",
                  on ? "bg-[#2a261d] shadow-[inset_0_0_0_1px_rgba(232,182,76,0.25)]" : "hover:bg-white/[0.03]",
                )}
              >
                <div className={cx("font-mono text-[15px] font-black", on ? "text-[#e8b64c]" : "text-white/85")}>{p.days}D</div>
                <div className={cx("font-mono text-[11.5px] font-bold", on ? "text-[#4fd1a1]" : "text-[#8b8f98]")}>
                  {p.apyPercent}% APY
                </div>
              </button>
            );
          })}
        </div>
      </PanelBand>

      <PanelBand>
        <div className="mb-2 flex items-center justify-between">
          <MicroLabel>Amount</MicroLabel>
          <span className="font-mono text-[11px] text-[#8b8f98]">
            Balance <span className="text-white/85">{formatRicoAmount(balance)}</span>
          </span>
        </div>
        <div
          className={cx(
            "flex items-center gap-2 rounded-xl border bg-[#0b0c0f] px-3 py-2",
            error ? "border-[#ef6b6b]/50" : "border-white/[0.08] focus-within:border-[#e8b64c]/50",
          )}
        >
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            inputMode="decimal"
            placeholder="0.00"
            disabled={!connected}
            className="min-w-0 flex-1 bg-transparent !font-mono text-[20px] font-bold tabular-nums text-white outline-none placeholder:text-white/20"
          />
          <span className="font-mono text-[12px] font-bold text-[#8b8f98]">RICO</span>
          <button
            type="button"
            disabled={!connected || balance === zero}
            onClick={() => setInput(formatUnits(balance, 18))}
            className="rounded-md bg-[#2b2415] px-2 py-1 !font-mono text-[11px] font-bold text-[#e8b64c] disabled:opacity-40"
          >
            MAX
          </button>
        </div>
        {error && <p className="mt-2 font-mono text-[11.5px] text-[#ef6b6b]">{error}</p>}

        <div className="mt-3 grid grid-cols-3 gap-2">
          <PanelTile label="Reward" value={`+${formatRicoCompact(reward)}`} tone="green" />
          <PanelTile label="Size bonus" value={`+${formatRicoCompact(bonus)}`} tone={bonus > zero ? "gold" : "default"} />
          <PanelTile label="Unlocks" value={now ? formatMonth(now + plan.days * DAY) : "—"} tone="red" />
        </div>

        <div className="mt-4 flex flex-wrap gap-1.5">
          <PanelChip tone="gold" className="!text-[10.5px]">Bonus 1% ≥15K · 5% ≥70K</PanelChip>
          <PanelChip tone="muted" className="!text-[10.5px]">Early exit penalty</PanelChip>
        </div>
        {now > 0 && (
          <p className="mt-3 text-[12px] leading-relaxed text-[#8b8f98]">
            Locked until <span className="text-white/85">{formatDate(now + plan.days * DAY)}</span>. Unstaking
            earlier forfeits the reward and costs an exit penalty.
          </p>
        )}
      </PanelBand>

      <SplitActions
        left={{
          label: hasAmount && !needsApproval ? "Approved" : "Approve",
          onClick: onApprove,
          disabled: blocked || !needsApproval,
          busy: pending === "approve",
          hint: connected ? (needsApproval ? "step 1" : hasAmount ? "✓" : "enter amount") : "connect wallet",
        }}
        right={{
          label: "Stake",
          onClick: () => amount && onStake(amount, plan.days),
          disabled: blocked || needsApproval,
          busy: pending === "stake",
          hint: `lock ${plan.days}D · ${plan.apyPercent}%`,
        }}
      />
    </PanelCard>
  );
};

// ===================================================================
//                            POSITION
// ===================================================================

const LegacyPositionCard = ({
  position: p,
  now,
  pending,
  wrongChain,
  onUnstake,
  onRestake,
}: LegacyStakingViewProps & { position: LegacyPosition; now: number }) => {
  const [open, setOpen] = useState(false);
  const [confirmEarly, setConfirmEarly] = useState(false);

  const end = p.startTime + p.duration;
  const matured = now >= end;
  const elapsed = p.duration > 0 && now > 0 ? Math.min(1, Math.max(0, (now - p.startTime) / p.duration)) : 0;
  const reward = legacyTermReward(p.amount, p.apyPercent, p.duration);
  const atUnlock = p.amount + reward + p.bonus + p.pendingReward;
  const busy = pending !== null;

  // Quarter marks along the lock.
  const marks = [0.25, 0.5, 0.75, 1];
  const markLabel = (f: number) => `${Math.round((p.duration * f) / DAY)}D`;
  const toneAt = (f: number): PanelTrackTone =>
    !p.isActive ? "done" : f === 1 && matured ? "final" : elapsed >= f ? "done" : "pending";

  return (
    <PanelCard>
      <PanelHeader
        title={
          <>
            RICO<span className="text-[#e8b64c]">·</span>
            {Math.round(p.duration / DAY)}D
          </>
        }
        subtitle={`RICO stake · ${!p.isActive ? "closed" : matured ? "matured" : "locked"}`}
        tag={positionTag(p.index)}
        accent={p.isActive ? `${matured ? "Matured" : "Unlocks"} ${formatDate(end)}` : "Position closed"}
        chips={
          <>
            <PanelChip tone={p.isActive ? "green" : "muted"}>{p.apyPercent}%</PanelChip>
            <PanelChip tone="dark">{Math.round(p.duration / DAY)}D</PanelChip>
          </>
        }
      />

      <PanelBand>
        <div className="grid grid-cols-[1fr_1fr_1.25fr] gap-3">
          <div className="min-w-0">
            <MicroLabel>Staked</MicroLabel>
            <div className="mt-1 truncate font-mono text-[14px] font-bold tabular-nums text-white">
              {formatRicoCompact(p.amount)}
            </div>
          </div>
          <div className="min-w-0">
            <MicroLabel>At term</MicroLabel>
            <div className="mt-1 truncate font-mono text-[14px] font-bold tabular-nums text-white">
              +{formatRicoCompact(reward)}
            </div>
          </div>
          <div className="min-w-0 text-right">
            <MicroLabel>Pending</MicroLabel>
            <div className="mt-1 truncate font-mono text-[16px] font-bold tabular-nums text-[#4fd1a1]">
              +{formatRicoAmount(p.pendingReward, 4)}
            </div>
            <div className="font-mono text-[10.5px] text-[#4fd1a1]/80">shared rewards</div>
          </div>
        </div>
      </PanelBand>

      <PanelBand className="!pt-0 border-t-0">
        <div className="grid grid-cols-2 gap-2 @lg:grid-cols-4">
          <PanelTile label="Size bonus" value={formatRicoCompact(p.bonus)} tone={p.bonus > BigInt(0) ? "gold" : "default"} />
          <PanelTile label="APY" value={`${p.apyPercent}%`} />
          <PanelTile label="Progress" value={`${Math.floor(elapsed * 100)}%`} />
          <PanelTile
            label="Unlock"
            value={!p.isActive ? "Closed" : matured ? "Open" : formatSpan(end - now)}
            tone={matured || !p.isActive ? "gold" : "red"}
          />
        </div>
      </PanelBand>

      <PanelBand>
        <PanelHeading
          left={!p.isActive ? "Closed" : matured ? "Matured" : "Lock active"}
          right={!p.isActive ? "—" : matured ? "Ready to exit" : "Early exit costs"}
          tone={!p.isActive ? "muted" : matured ? "gold" : "green"}
        />
        <PanelTrack
          progress={p.isActive ? elapsed : 1}
          marker={p.isActive && !matured && now > 0 ? Math.max(0.06, elapsed) : null}
          nodes={[
            { label: "IN", at: 0, tone: "start", title: `Started ${formatDate(p.startTime)}` },
            ...marks.map((f) => ({ label: markLabel(f), at: f, tone: toneAt(f) })),
          ]}
        />
        <div className="mt-3 flex items-center justify-between font-mono text-[12.5px] text-[#9aa0a9]">
          <span>{formatDate(p.startTime)}</span>
          <span>{formatDate(end)}</span>
        </div>

        {p.isActive && (
          <div className="mt-4 grid grid-cols-2 gap-2">
            <PanelTarget
              title="Exit now"
              status={matured ? "FULL" : "EARLY"}
              statusTone={matured ? "green" : "red"}
              value={matured ? `${formatRicoCompact(atUnlock)}` : `< ${formatRicoCompact(p.amount)}`}
              valueTone={matured ? "green" : "red"}
              helper={matured ? "Principal + reward + bonus" : "Reward forfeited, penalty applies"}
            />
            <PanelTarget
              title="At unlock"
              status={matured ? "NOW" : formatMonth(end)}
              statusTone={matured ? "gold" : "muted"}
              value={formatRicoCompact(atUnlock)}
              helper="Principal + reward + bonus"
            />
          </div>
        )}
      </PanelBand>

      <PanelDetails title="Position details" open={open} onToggle={() => setOpen((v) => !v)}>
        <PanelRow label="Position" value={`#${p.index} on the current staking contract`} />
        <PanelRow label="Started" value={formatDateTime(p.startTime)} />
        <PanelRow label="Unlocks" value={formatDateTime(end)} />
        <PanelRow label="Principal" value={`${formatRicoAmount(p.amount)} RICO`} />
        <PanelRow label="Reward at term" value={`${formatRicoAmount(reward)} RICO`} />
        <PanelRow label="Size bonus" value={`${formatRicoAmount(p.bonus)} RICO`} />
        <PanelRow label="Shared rewards" value={`${formatRicoAmount(p.pendingReward, 4)} RICO`} />
        {p.isActive && (
          <div className="pt-3">
            <MicroLabel className="mb-2">Restake into</MicroLabel>
            <div className="flex flex-wrap gap-2">
              {LEGACY_PLANS.map((plan) => (
                <button
                  key={plan.days}
                  type="button"
                  disabled={busy || wrongChain}
                  onClick={() => onRestake(p.index, plan.days)}
                  className="rounded-lg border border-white/10 bg-[#131519] px-3 py-2 !font-mono text-[12px] font-bold text-white/90 transition hover:border-[#e8b64c]/50 disabled:opacity-50"
                >
                  {pending === `restake-${p.index}` ? "…" : `${plan.days}D · ${plan.apyPercent}%`}
                </button>
              ))}
            </div>
          </div>
        )}
      </PanelDetails>

      {p.isActive && (
        <SplitActions
          left={{
            label: matured ? "Unstake" : confirmEarly ? "Confirm exit" : "Unstake early",
            onClick: () => {
              if (matured || confirmEarly) {
                setConfirmEarly(false);
                onUnstake(p.index);
              } else {
                setConfirmEarly(true);
              }
            },
            disabled: busy || wrongChain,
            busy: pending === `unstake-${p.index}`,
            hint: matured ? `${formatRicoCompact(atUnlock)} RICO` : confirmEarly ? "tap again · penalty applies" : "penalty applies",
          }}
          right={{
            label: "Restake",
            onClick: () => setOpen(true),
            disabled: busy || wrongChain,
            busy: pending === `restake-${p.index}`,
            hint: "choose a new term",
          }}
        />
      )}
    </PanelCard>
  );
};

// ===================================================================
//                           OWNER TOOLS
// ===================================================================

const isAddress = (v: string): v is `0x${string}` => /^0x[a-fA-F0-9]{40}$/.test(v);

const parse = (v: string, decimals = 18) => {
  try {
    return v.trim() ? parseUnits(v.trim(), decimals) : null;
  } catch {
    return null;
  }
};

const Field = ({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
}) => (
  <input
    value={value}
    onChange={(e) => onChange(e.target.value)}
    placeholder={placeholder}
    className="min-w-0 flex-1 rounded-lg border border-white/[0.08] bg-[#0b0c0f] px-3 py-2 !font-mono text-[13px] text-white outline-none placeholder:text-white/25 focus:border-[#e8b64c]/50"
  />
);

const ToolButton = ({
  label,
  onClick,
  disabled,
  danger,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  danger?: boolean;
}) => (
  <button
    type="button"
    onClick={onClick}
    disabled={disabled}
    className={cx(
      "shrink-0 rounded-lg px-3 py-2 !font-mono text-[12px] font-bold transition disabled:opacity-40",
      danger ? "bg-[#2e1414] text-[#ef6b6b] hover:bg-[#3a1818]" : "bg-[#2b2415] text-[#e8b64c] hover:bg-[#382e1a]",
    )}
  >
    {label}
  </button>
);

const OwnerCard = ({ owner, paused, pending, wrongChain, ownerActions }: LegacyStakingViewProps) => {
  const [fund, setFund] = useState("");
  const [recoverAddr, setRecoverAddr] = useState("");
  const [recoverAmt, setRecoverAmt] = useState("");
  const [recoverDec, setRecoverDec] = useState("18");
  const [newOwner, setNewOwner] = useState("");
  const [armRenounce, setArmRenounce] = useState(false);
  const busy = pending !== null || wrongChain;

  const fundAmount = parse(fund);
  const dec = Number(recoverDec);
  const recoverAmount = Number.isInteger(dec) && dec >= 0 && dec <= 36 ? parse(recoverAmt, dec) : null;

  return (
    <PanelCard className="!border-[#ef6b6b]/25">
      <PanelHeader
        badge="OW"
        title="OWNER"
        subtitle="Treasury & protocol controls"
        tag={owner ? `${owner.slice(0, 6)}…${owner.slice(-4)}` : undefined}
        chips={<PanelChip tone={paused ? "red" : "green"}>{paused ? "Paused" : "Live"}</PanelChip>}
      />

      <PanelBand>
        <MicroLabel className="mb-2">Fund reward pool</MicroLabel>
        <div className="flex gap-2">
          <Field value={fund} onChange={setFund} placeholder="Amount of RICO" />
          <ToolButton
            label={pending === "fundRewardPool" ? "…" : "Fund"}
            disabled={busy || !fundAmount}
            onClick={() => fundAmount && ownerActions.fundRewardPool(fundAmount)}
          />
        </div>
      </PanelBand>

      <PanelBand>
        <MicroLabel className="mb-2">Contract state</MicroLabel>
        <div className="flex gap-2">
          <ToolButton
            label={pending === "pause" ? "…" : "Pause"}
            danger
            disabled={busy || paused}
            onClick={() => ownerActions.setPaused(true)}
          />
          <ToolButton
            label={pending === "unpause" ? "…" : "Unpause"}
            disabled={busy || !paused}
            onClick={() => ownerActions.setPaused(false)}
          />
        </div>
      </PanelBand>

      <PanelBand>
        <MicroLabel className="mb-2">Recover token</MicroLabel>
        <div className="space-y-2">
          <Field value={recoverAddr} onChange={setRecoverAddr} placeholder="Token address 0x…" />
          <div className="flex gap-2">
            <Field value={recoverAmt} onChange={setRecoverAmt} placeholder="Amount" />
            <div className="w-20">
              <Field value={recoverDec} onChange={setRecoverDec} placeholder="Dec" />
            </div>
            <ToolButton
              label={pending === "recoverToken" ? "…" : "Recover"}
              disabled={busy || !isAddress(recoverAddr) || !recoverAmount}
              onClick={() => isAddress(recoverAddr) && recoverAmount && ownerActions.recoverToken(recoverAddr, recoverAmount)}
            />
          </div>
        </div>
      </PanelBand>

      <PanelBand>
        <MicroLabel className="mb-2">Ownership</MicroLabel>
        <div className="flex gap-2">
          <Field value={newOwner} onChange={setNewOwner} placeholder="New owner 0x…" />
          <ToolButton
            label={pending === "transferOwnership" ? "…" : "Transfer"}
            danger
            disabled={busy || !isAddress(newOwner)}
            onClick={() => isAddress(newOwner) && ownerActions.transferOwnership(newOwner)}
          />
        </div>
        <div className="mt-3 flex items-center justify-between gap-3">
          <p className="text-[11.5px] text-[#8b8f98]">Renouncing removes every owner control, permanently.</p>
          <ToolButton
            label={pending === "renounceOwnership" ? "…" : armRenounce ? "Confirm renounce" : "Renounce"}
            danger
            disabled={busy}
            onClick={() => {
              if (armRenounce) {
                setArmRenounce(false);
                ownerActions.renounceOwnership();
              } else {
                setArmRenounce(true);
              }
            }}
          />
        </div>
      </PanelBand>
    </PanelCard>
  );
};
