"use client";

import { useMemo, useState } from "react";
import { formatUnits, parseUnits } from "viem";

import { ActionBar, Band, Card, Chip, MicroLabel, Tile, TokenBadge, cx } from "./primitives";
import {
  DAY_SECONDS,
  formatApy,
  formatDate,
  formatRicoAmount,
  formatMonth,
  formatRicoCompact,
  planLabel,
  planName,
  rewardFor,
} from "./stakingMath";
import type { StakingPlan } from "./useStakingV2";

export type StakeTicketProps = {
  plans: StakingPlan[];
  now: number;
  balance: bigint;
  allowance: bigint;
  minStake: bigint;
  connected: boolean;
  paused: boolean;
  pendingAction: string | null;
  onApprove: (amount: bigint) => void;
  onStake: (amount: bigint, duration: number) => void;
};

/**
 * Open a new position. Styled as a card in the same family as the
 * positions, with Approve | Stake in the split action bar.
 */
export const StakeTicket = ({
  plans,
  now,
  balance,
  allowance,
  minStake,
  connected,
  paused,
  pendingAction,
  onApprove,
  onStake,
}: StakeTicketProps) => {
  const [selected, setSelected] = useState<number | null>(null);
  const [input, setInput] = useState("");

  // Default to the longest plan once the tiers have loaded.
  const plan = useMemo(
    () => plans.find((p) => p.duration === selected) ?? plans[plans.length - 1],
    [plans, selected],
  );

  const amount = useMemo(() => {
    const raw = input.trim();
    if (!raw) return null;
    try {
      return parseUnits(raw, 18);
    } catch {
      return null;
    }
  }, [input]);

  const zero = BigInt(0);
  const hasAmount = amount !== null && amount > zero;
  const tooMuch = hasAmount && amount! > balance;
  const tooLittle = hasAmount && amount! < minStake;
  const invalid = input.trim().length > 0 && amount === null;
  const needsApproval = hasAmount && allowance < amount!;

  const termReward = plan && hasAmount ? rewardFor(amount!, plan.apyBps, plan.duration) : zero;
  const daily = plan && hasAmount ? rewardFor(amount!, plan.apyBps, DAY_SECONDS) : zero;

  const error = !connected
    ? null
    : invalid
      ? "Enter a valid amount."
      : tooMuch
        ? "More than your wallet balance."
        : tooLittle
          ? `Minimum stake is ${formatRicoAmount(minStake)} RICO.`
          : null;

  const blocked = !connected || paused || !plan || !hasAmount || Boolean(error) || pendingAction !== null;

  return (
    <Card>
      <div className="px-4 pb-4 pt-4 sm:px-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2.5">
              <TokenBadge />
              <h2 className="!font-mono text-[19px] font-black tracking-tight text-white">NEW STAKE</h2>
            </div>
            <div className="mt-2 font-mono text-[11.5px] font-semibold uppercase tracking-wide text-[#9aa0a9]">
              RICO STAKE · FIXED TERM
            </div>
          </div>
          {plan && (
            <div className="flex shrink-0 items-center gap-1.5">
              <Chip tone="green">{formatApy(plan.apyBps)}</Chip>
              <Chip tone="dark">{planLabel(plan.duration)}</Chip>
            </div>
          )}
        </div>
      </div>

      {/* plan picker — styled like the reference's Active | Pending switch */}
      <Band>
        <MicroLabel className="mb-2">Plan</MicroLabel>
        <div className="grid grid-cols-3 gap-1.5 rounded-2xl border border-white/[0.08] bg-[#0b0c0f] p-1.5">
          {plans.length === 0 &&
            [0, 1, 2].map((i) => <div key={i} className="h-[58px] animate-pulse rounded-xl bg-white/[0.03]" />)}
          {plans.map((p) => {
            const active = p.duration === plan?.duration;
            return (
              <button
                key={p.duration}
                type="button"
                onClick={() => setSelected(p.duration)}
                className={cx(
                  "rounded-xl px-2 py-2.5 text-center transition",
                  active ? "bg-[#2a261d] shadow-[inset_0_0_0_1px_rgba(232,182,76,0.25)]" : "hover:bg-white/[0.03]",
                )}
              >
                <div className={cx("font-mono text-[15px] font-black", active ? "text-[#e8b64c]" : "text-white/85")}>
                  {planLabel(p.duration)}
                </div>
                <div className={cx("font-mono text-[11.5px] font-bold", active ? "text-[#4fd1a1]" : "text-[#8b8f98]")}>
                  {formatApy(p.apyBps)} APY
                </div>
              </button>
            );
          })}
        </div>
      </Band>

      {/* amount */}
      <Band>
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

        {plan && (
          <div className="mt-3 grid grid-cols-3 gap-2">
            <Tile label="Term reward" value={`+${formatRicoCompact(termReward)}`} tone="green" />
            <Tile label="Daily" value={formatRicoAmount(daily)} />
            <Tile label="Unlocks" value={now ? formatMonth(now + plan.duration) : "—"} tone="red" />
          </div>
        )}

        <div className="mt-4 flex flex-wrap gap-1.5">
          <Chip tone="green" className="!text-[10.5px]">
            Claim / 30D
          </Chip>
          <Chip tone="muted" className="!text-[10.5px]">
            Early exit off
          </Chip>
          <Chip tone="dark" className="!text-[10.5px]">
            Principal at unlock
          </Chip>
        </div>

        {plan && now > 0 && (
          <p className="mt-3 text-[12px] leading-relaxed text-[#8b8f98]">
            {planName(plan.duration)}: your RICO is locked until{" "}
            <span className="text-white/85">{formatDate(now + plan.duration)}</span> and cannot be withdrawn
            before then. Rewards accrue every second and can be claimed every 30 days.
          </p>
        )}
        {paused && (
          <p className="mt-3 font-mono text-[11.5px] text-[#ef6b6b]">Staking is paused by the operator.</p>
        )}
      </Band>

      <ActionBar
        left={{
          label: hasAmount && !needsApproval ? "Approved" : "Approve",
          onClick: () => amount && onApprove(amount),
          disabled: blocked || !needsApproval,
          busy: pendingAction === "approve",
          hint: connected ? (needsApproval ? "step 1" : hasAmount ? "✓" : "enter amount") : "connect wallet",
        }}
        right={{
          label: "Stake",
          onClick: () => amount && plan && onStake(amount, plan.duration),
          disabled: blocked || needsApproval,
          busy: pendingAction === "stake",
          hint: plan ? `lock ${planLabel(plan.duration)} · ${formatApy(plan.apyBps)}` : undefined,
        }}
      />
    </Card>
  );
};
