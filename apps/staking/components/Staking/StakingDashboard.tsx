"use client";

import { useMemo, useState } from "react";

import { PositionCard } from "./PositionCard";
import { StakeTicket } from "./StakeTicket";
import { Card, ClockIcon, MicroLabel, ShieldIcon, Spinner, Tile, cx, useNow } from "./primitives";
import {
  DEFAULT_CLAIM_INTERVAL,
  canClaim,
  claimableNow,
  formatApy,
  formatRicoAmount,
  formatSpan,
  planName,
  isUnlocked,
  unlocksAt,
  type StakePosition,
} from "./stakingMath";
import type { StakingPlan } from "./useStakingV2";

export type StakingDashboardProps = {
  connected: boolean;
  wrongChain: boolean;
  loading: boolean;
  paused: boolean;
  plans: StakingPlan[];
  positions: StakePosition[];
  claimInterval?: number;
  balance: bigint;
  allowance: bigint;
  minStake: bigint;
  owedRewards: bigint;
  totalStaked: bigint;
  rewardPool: bigint;
  pendingAction: string | null;
  explorerUrl?: string;
  onApprove: (amount: bigint) => void;
  onStake: (amount: bigint, duration: number) => void;
  onClaim: (index: number) => void;
  onClaimAll: () => void;
  onClaimOwed: () => void;
  onUnstake: (index: number) => void;
  onRestake: (index: number, duration: number) => void;
};

type Tab = "locked" | "unlocked";

/**
 * Purely presentational so it can be rendered from live contract state or
 * from fixtures (see app/dev/staking-preview).
 */
export const StakingDashboard = (props: StakingDashboardProps) => {
  const {
    connected,
    wrongChain,
    loading,
    plans,
    positions,
    claimInterval = DEFAULT_CLAIM_INTERVAL,
    owedRewards,
    totalStaked,
    rewardPool,
    pendingAction,
  } = props;

  const now = useNow();
  const clockReady = now > 0;
  const [tab, setTab] = useState<Tab>("locked");

  const active = useMemo(() => positions.filter((p) => p.isActive), [positions]);
  const locked = active.filter((p) => !isUnlocked(p, now));
  const unlocked = active.filter((p) => isUnlocked(p, now));
  const shown = tab === "locked" ? locked : unlocked;

  const staked = active.reduce((sum, p) => sum + p.amount, BigInt(0));
  const claimable = active.reduce((sum, p) => sum + claimableNow(p, now), BigInt(0));
  const claimableReady = active
    .filter((p) => !isUnlocked(p, now) && canClaim(p, now, claimInterval))
    .reduce((sum, p) => sum + claimableNow(p, now), BigInt(0));
  const nextUnlock = locked.reduce<StakePosition | null>(
    (soonest, p) => (!soonest || unlocksAt(p) < unlocksAt(soonest) ? p : soonest),
    null,
  );

  return (
    <div className="mx-auto w-full max-w-7xl space-y-5">
      {/* ---------------- heading ---------------- */}
      <div className="text-center">
        <p className="font-mono text-[11px] font-bold uppercase tracking-[0.28em] text-[#e8b64c]">Rico Staking</p>
        <h1 className="mt-2 text-3xl font-semibold text-white md:text-4xl">Lock RICO, earn a fixed APY</h1>
        <p className="mx-auto mt-2 max-w-xl text-sm text-[#9aa0a9]">
          {plans.length > 0 &&
            `${plans.map((p) => `${planName(p.duration).replace(" Plan", "")} ${formatApy(p.apyBps)}`).join(" · ")}. `}
          Claim rewards every {Math.round(claimInterval / 86_400)} days — principal unlocks when your plan
          ends.
        </p>
      </div>

      {/* ---------------- portfolio strip ---------------- */}
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        <Tile label="Your staked" value={formatRicoAmount(staked)} sub="RICO" />
        <Tile label="Earned (live)" value={`+${formatRicoAmount(claimable, 4)}`} tone="green" sub="RICO" />
        <Tile
          label="Next unlock"
          value={!clockReady ? "—" : nextUnlock ? formatSpan(unlocksAt(nextUnlock) - now) : unlocked.length ? "Now" : "—"}
          tone={!nextUnlock && unlocked.length ? "gold" : "red"}
          sub={nextUnlock ? `position ${nextUnlock.index + 1}` : undefined}
        />
        <Tile
          label="Pool"
          value={formatRicoAmount(rewardPool, 0)}
          sub={`${formatRicoAmount(totalStaked, 0)} staked`}
        />
      </div>

      {wrongChain && connected && (
        <Notice tone="red">Switch your wallet to BNB Smart Chain to stake, claim or withdraw.</Notice>
      )}

      {owedRewards > BigInt(0) && (
        <Notice tone="gold">
          <span className="flex flex-wrap items-center justify-between gap-3">
            <span>
              <b className="font-mono">{formatRicoAmount(owedRewards)} RICO</b> in rewards could not be paid
              when they were settled because the pool was short. They are still yours.
            </span>
            <button
              type="button"
              onClick={props.onClaimOwed}
              disabled={pendingAction !== null}
              className="rounded-lg bg-[#e8b64c] px-3 py-1.5 !font-mono text-[12px] font-bold text-[#1a1405] disabled:opacity-50"
            >
              {pendingAction === "claimOwed" ? "…" : "Collect"}
            </button>
          </span>
        </Notice>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)] lg:items-start">
        {/* ---------------- new stake ---------------- */}
        <div className="min-w-0 lg:sticky lg:top-24">
          <StakeTicket
            plans={plans}
            now={now}
            balance={props.balance}
            allowance={props.allowance}
            minStake={props.minStake}
            connected={connected && !wrongChain}
            paused={props.paused}
            pendingAction={pendingAction}
            onApprove={props.onApprove}
            onStake={props.onStake}
          />
        </div>

        {/* ---------------- positions ---------------- */}
        <div className="min-w-0 space-y-4">
          {/* Locked | Unlocked — the reference's Active | Pending switch */}
          <Card className="!rounded-[20px] p-1.5">
            <div className="grid grid-cols-2 gap-1.5">
              <TabButton
                active={tab === "locked"}
                onClick={() => setTab("locked")}
                icon={<ShieldIcon />}
                label="Locked"
                count={locked.length}
              />
              <TabButton
                active={tab === "unlocked"}
                onClick={() => setTab("unlocked")}
                icon={<ClockIcon />}
                label="Unlocked"
                count={unlocked.length}
              />
            </div>
          </Card>

          {tab === "locked" && locked.length > 0 && (
            <div className="flex items-center justify-between px-1">
              <MicroLabel>
                Claimable now{" "}
                <span className="text-[#4fd1a1]">{formatRicoAmount(claimableReady)} RICO</span>
              </MicroLabel>
              <button
                type="button"
                onClick={props.onClaimAll}
                disabled={claimableReady === BigInt(0) || pendingAction !== null}
                className="flex items-center gap-2 rounded-lg border border-[#e8b64c]/30 px-3 py-1.5 !font-mono text-[12px] font-bold text-[#e8b64c] transition hover:bg-[#e8b64c]/10 disabled:opacity-40"
              >
                {pendingAction === "claimAll" && <Spinner />}
                Claim all
              </button>
            </div>
          )}

          {!connected ? (
            <Empty title="Connect your wallet" body="Your staking positions will appear here." />
          ) : loading || !clockReady ? (
            <Empty title="Loading positions…" body="Reading your stakes from BNB Smart Chain." />
          ) : shown.length === 0 ? (
            tab === "locked" ? (
              <Empty
                title="No locked positions"
                body="Pick a plan and stake to open your first position."
              />
            ) : (
              <Empty
                title="Nothing unlocked yet"
                body={
                  nextUnlock
                    ? `Your next position unlocks in ${formatSpan(unlocksAt(nextUnlock) - now)}.`
                    : "Positions move here once their plan ends."
                }
              />
            )
          ) : (
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
              {shown.map((p) => (
                <PositionCard
                  key={p.index}
                  position={p}
                  now={now}
                  claimInterval={claimInterval}
                  plans={plans}
                  pendingAction={pendingAction}
                  onClaim={props.onClaim}
                  onUnstake={props.onUnstake}
                  onRestake={props.onRestake}
                  explorerUrl={props.explorerUrl}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

const TabButton = ({
  active,
  onClick,
  icon,
  label,
  count,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
  count: number;
}) => (
  <button
    type="button"
    onClick={onClick}
    className={cx(
      "flex min-w-0 items-center justify-between gap-2 rounded-2xl px-3 py-3 transition sm:px-4 sm:py-3.5",
      active ? "bg-[#2a261d]" : "hover:bg-white/[0.03]",
    )}
  >
    <span
      className={cx(
        "flex min-w-0 items-center gap-2 truncate text-[15px] font-semibold sm:text-[17px]",
        active ? "text-[#e8b64c]" : "text-white/70",
      )}
    >
      {icon}
      {label}
    </span>
    <span
      className={cx(
        "flex h-7 min-w-7 shrink-0 items-center justify-center rounded-full px-2 font-mono text-[12px] font-black",
        active ? "bg-[#e8b64c] text-[#1a1405]" : "bg-black text-white/90",
      )}
    >
      {count}
    </span>
  </button>
);

const Empty = ({ title, body }: { title: string; body: string }) => (
  <Card className="px-6 py-12 text-center">
    <p className="text-[15px] font-semibold text-white/90">{title}</p>
    <p className="mt-1 text-[13px] text-[#8b8f98]">{body}</p>
  </Card>
);

const Notice = ({ tone, children }: { tone: "gold" | "red"; children: React.ReactNode }) => (
  <div
    className={cx(
      "rounded-2xl border px-4 py-3 text-[13px]",
      tone === "gold"
        ? "border-[#e8b64c]/30 bg-[#2b2415]/60 text-[#f1dca8]"
        : "border-[#ef6b6b]/30 bg-[#2e1414]/60 text-[#f3b1b1]",
    )}
  >
    {children}
  </div>
);
