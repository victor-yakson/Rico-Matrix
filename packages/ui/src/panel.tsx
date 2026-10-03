"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import Link from "next/link";

// Visual language taken from the position-card reference: near-black cards,
// hairline borders, mono figures, uppercase micro-labels, and a small set of
// tinted chips. Shared by the staking, migration and rewards pages; the rest
// of the product's theme is untouched.

export const cx = (...parts: Array<string | false | null | undefined>) =>
  parts.filter(Boolean).join(" ");

const subscribeToClock = (onTick: () => void) => {
  const id = setInterval(onTick, 1_000);
  return () => clearInterval(id);
};
const clientSeconds = () => Math.floor(Date.now() / 1000);
const serverSeconds = () => 0;

/**
 * Current unix time in seconds, ticking every second so accruing rewards and
 * countdowns move. Returns 0 during server render and hydration, so markup
 * never mismatches — callers treat 0 as "not ready yet".
 */
export const useNowSeconds = () => useSyncExternalStore(subscribeToClock, clientSeconds, serverSeconds);

export const PanelCard = ({ children, className }: { children: ReactNode; className?: string }) => (
  <div
    className={cx(
      // @container: rows inside a card lay out by the card's own width, since
      // the same card appears full-width on phones and in a column on desktop.
      "@container overflow-hidden rounded-[22px] border border-white/[0.08] bg-[#0e0f12] shadow-[0_24px_60px_rgba(0,0,0,0.45)]",
      className,
    )}
  >
    {children}
  </div>
);

/** A horizontal band inside a card, separated by a hairline. */
export const PanelBand = ({ children, className }: { children: ReactNode; className?: string }) => (
  <div className={cx("border-t border-white/[0.06] px-4 py-4 sm:px-5", className)}>{children}</div>
);

export const MicroLabel = ({ children, className }: { children: ReactNode; className?: string }) => (
  <div className={cx("font-mono text-[10.5px] font-medium uppercase tracking-[0.14em] text-[#8b8f98]", className)}>
    {children}
  </div>
);

export type PanelChipTone = "green" | "gold" | "red" | "dark" | "muted";

const CHIP: Record<PanelChipTone, string> = {
  green: "bg-[#0f2a22] text-[#4fd1a1]",
  gold: "bg-[#2b2415] text-[#e8b64c]",
  red: "bg-[#2e1414] text-[#ef6b6b]",
  dark: "bg-[#17191e] text-white/90",
  muted: "bg-[#131519] text-[#9aa0a9]",
};

export const PanelChip = ({
  tone = "dark",
  children,
  className,
}: {
  tone?: PanelChipTone;
  children: ReactNode;
  className?: string;
}) => (
  <span
    className={cx(
      "inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-mono text-[11.5px] font-bold uppercase tracking-wide",
      CHIP[tone],
      className,
    )}
  >
    {children}
  </span>
);

export type PanelTileTone = "default" | "green" | "red" | "gold";

const TILE_VALUE: Record<PanelTileTone, string> = {
  default: "text-white",
  green: "text-[#4fd1a1]",
  red: "text-[#ef6b6b]",
  gold: "text-[#e8b64c]",
};

export const PanelTile = ({
  label,
  value,
  tone = "default",
  sub,
}: {
  label: ReactNode;
  value: ReactNode;
  tone?: PanelTileTone;
  sub?: ReactNode;
}) => (
  <div className="min-w-0 rounded-xl border border-white/[0.08] bg-[#0b0c0f] px-3 py-2.5">
    <MicroLabel className="!text-[9.5px]">{label}</MicroLabel>
    <div className={cx("mt-1 truncate font-mono text-[14px] font-bold tabular-nums", TILE_VALUE[tone])}>{value}</div>
    {sub && <div className="mt-0.5 truncate font-mono text-[10.5px] text-[#8b8f98]">{sub}</div>}
  </div>
);

/** The square exchange badge from the reference ("BY"), reused as a RICO mark. */
export const TokenBadge = ({ label = "RC" }: { label?: string }) => (
  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-[#e8b64c] font-mono text-[11px] font-black text-[#1a1405]">
    {label}
  </span>
);

export const PanelSpinner = () => (
  <span className="inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" />
);

/** The split action footer — "Market | Pending" in the reference. */
export const SplitActions = ({
  left,
  right,
}: {
  left: SplitActionProps;
  right: SplitActionProps;
}) => (
  <div className="grid grid-cols-2 divide-x divide-white/[0.06] border-t border-white/[0.06]">
    <ActionButton {...left} primary />
    <ActionButton {...right} />
  </div>
);

/**
 * One full-width action, for a flow that should read as a single step.
 *
 * Splitting "approve" from "the thing you came to do" exposes an ERC-20
 * detail as a user decision: only one half is ever live, and people stop
 * after the approval believing they are finished.
 */
export const PrimaryAction = (props: SplitActionProps) => (
  <div className="border-t border-white/[0.06]">
    <ActionButton {...props} primary />
  </div>
);

export type SplitActionProps = {
  label: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  busy?: boolean;
  hint?: ReactNode;
};

const ActionButton = ({ label, onClick, disabled, busy, hint, primary }: SplitActionProps & { primary?: boolean }) => (
  <button
    type="button"
    onClick={onClick}
    disabled={disabled || busy}
    className={cx(
      "flex min-h-[58px] flex-col items-center justify-center gap-0.5 px-3 py-3 text-[15px] font-semibold transition",
      "disabled:cursor-not-allowed",
      primary ? "text-[#e8b64c] enabled:hover:bg-[#e8b64c]/[0.06]" : "text-white/90 enabled:hover:bg-white/[0.04]",
      (disabled || busy) && "opacity-55",
    )}
  >
    <span className="flex items-center gap-2">
      {busy && <PanelSpinner />}
      {label}
    </span>
    {hint && <span className="font-mono text-[10.5px] font-medium text-[#8b8f98]">{hint}</span>}
  </button>
);

export const ChevronDown = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={cx("h-5 w-5 shrink-0", className)}>
    <path d="m6 9 6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const ShieldIcon = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={cx("h-5 w-5 shrink-0", className)}>
    <path d="M12 3 5 6v5c0 4.5 3 8.2 7 10 4-1.8 7-5.5 7-10V6l-7-3Z" strokeLinejoin="round" />
    <path d="m9 12 2 2 4-4" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const ClockIcon = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={cx("h-5 w-5 shrink-0", className)}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7v5l3 2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const CoinsIcon = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={cx("h-4 w-4 shrink-0", className)}>
    <circle cx="9" cy="9" r="5.5" />
    <path d="M14.5 10.2a5.5 5.5 0 1 1-4.3 4.3" strokeLinecap="round" />
  </svg>
);

export const InfoIcon = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={cx("h-4 w-4 shrink-0", className)}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 11v5M12 8h.01" strokeLinecap="round" />
  </svg>
);

// ------------------------------------------------------------------
//  Track — the reference's SL → M → T1…T5 bar, generalised
// ------------------------------------------------------------------

export type PanelTrackTone = "start" | "done" | "ready" | "active" | "pending" | "final";

const TRACK_NODE: Record<PanelTrackTone, string> = {
  start: "bg-[#c2413f] text-white border-[#c2413f]",
  done: "bg-[#10362a] text-[#4fd1a1] border-[#1d5a45]",
  ready: "bg-[#2b2415] text-[#e8b64c] border-[#e8b64c]/60",
  active: "bg-[#1f1c16] text-white/85 border-white/10",
  pending: "bg-[#1f1c16] text-white/70 border-white/[0.06]",
  final: "bg-[#e8b64c] text-[#1a1405] border-[#e8b64c]",
};

export type PanelTrackNode = {
  label: ReactNode;
  /** 0–1 position along the rail. */
  at: number;
  tone: PanelTrackTone;
  title?: string;
};

const trackPct = (f: number) => `${(Math.min(1, Math.max(0, f)) * 100).toFixed(3)}%`;

/**
 * A rail with labelled nodes, a gold fill up to `progress`, and an optional
 * "you are here" marker.
 */
export const PanelTrack = ({
  nodes,
  progress,
  marker,
}: {
  nodes: PanelTrackNode[];
  progress: number;
  /** 0–1 marker position, or null to hide it. */
  marker?: number | null;
}) => (
  <div className="relative h-9 px-3.5">
    <div className="relative h-full">
      <div className="absolute left-0 right-0 top-1/2 h-[3px] -translate-y-1/2 rounded-full bg-[#2a2720]" />
      <div
        className="absolute left-0 top-1/2 h-[3px] -translate-y-1/2 rounded-full bg-gradient-to-r from-[#8a6d2c] to-[#e8b64c]"
        style={{ width: trackPct(progress) }}
      />

      {nodes.map((n, i) => (
        <span
          key={i}
          title={n.title}
          className={cx(
            "absolute top-1/2 flex h-7 min-w-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-md border px-1.5 font-mono text-[10px] font-bold",
            TRACK_NODE[n.tone],
          )}
          style={{ left: trackPct(n.at) }}
        >
          {n.label}
        </span>
      ))}

      {marker != null && (
        <div
          className="absolute top-1/2 z-10 flex -translate-x-1/2 -translate-y-1/2 items-center"
          style={{ left: trackPct(marker) }}
          title="Now"
        >
          {/* Narrow so it does not hide the node it passes. */}
          <span className="h-7 w-2.5 rounded-[3px] bg-[#e8b64c] shadow-[0_0_14px_rgba(232,182,76,0.55)]" />
          <span className="ml-[2px] h-5 w-1 rounded-sm bg-[#efe6d2]" />
        </div>
      )}
    </div>
  </div>
);

/** Section title row used inside a band: coloured label left, label right. */
export const PanelHeading = ({
  left,
  right,
  tone = "green",
}: {
  left: ReactNode;
  right?: ReactNode;
  tone?: "green" | "gold" | "red" | "muted";
}) => (
  <div className="mb-3 flex items-center justify-between gap-3">
    <span
      className={cx(
        "font-mono text-[12.5px] font-bold uppercase tracking-wide",
        tone === "green" && "text-[#4fd1a1]",
        tone === "gold" && "text-[#e8b64c]",
        tone === "red" && "text-[#ef6b6b]",
        tone === "muted" && "text-[#9aa0a9]",
      )}
    >
      {left}
    </span>
    {right && (
      <span className="font-mono text-[12.5px] font-bold uppercase tracking-wide text-white/90">{right}</span>
    )}
  </div>
);

/** The reference's TP card: title + status, a value, and a helper line. */
export const PanelTarget = ({
  title,
  status,
  statusTone = "muted",
  value,
  valueTone = "green",
  helper,
  children,
}: {
  title: ReactNode;
  status: ReactNode;
  statusTone?: "green" | "gold" | "red" | "muted" | "white";
  value?: ReactNode;
  valueTone?: "green" | "gold" | "dim" | "white" | "red";
  helper?: ReactNode;
  children?: ReactNode;
}) => (
  <div className="min-w-0 rounded-xl border border-white/[0.08] bg-[#0b0c0f] px-3 py-3">
    <div className="flex items-center justify-between gap-2">
      <span className="truncate font-mono text-[13px] font-bold text-white">{title}</span>
      <span
        className={cx(
          "shrink-0 font-mono text-[11px] font-bold",
          statusTone === "green" && "text-[#4fd1a1]",
          statusTone === "gold" && "text-[#e8b64c]",
          statusTone === "red" && "text-[#ef6b6b]",
          statusTone === "muted" && "text-white/70",
          statusTone === "white" && "text-white/90",
        )}
      >
        {status}
      </span>
    </div>
    {value != null && (
      <div
        className={cx(
          "mt-2 truncate text-right font-mono text-[14px] font-bold tabular-nums",
          valueTone === "green" && "text-[#4fd1a1]",
          valueTone === "gold" && "text-[#e8b64c]",
          valueTone === "dim" && "text-white/35",
          valueTone === "white" && "text-white",
          valueTone === "red" && "text-[#ef6b6b]",
        )}
      >
        {value}
      </div>
    )}
    {helper && <div className="mt-1 truncate text-[11px] text-[#8b8f98]">{helper}</div>}
    {children}
  </div>
);

/** Card header in the reference layout: badge + ticker, subline, gold line, chips. */
export const PanelHeader = ({
  badge = "RC",
  title,
  subtitle,
  tag,
  accent,
  chips,
}: {
  badge?: string;
  title: ReactNode;
  subtitle?: ReactNode;
  tag?: ReactNode;
  accent?: ReactNode;
  chips?: ReactNode;
}) => (
  <div className="px-4 pb-4 pt-4 sm:px-5">
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <div className="flex items-center gap-2.5">
          <TokenBadge label={badge} />
          {/* The theme styles headings globally with a serif; force mono. */}
          <h2 className="truncate !font-mono text-[19px] font-black tracking-tight text-white">{title}</h2>
        </div>
        {(subtitle || tag) && (
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {subtitle && (
              <span className="font-mono text-[11.5px] font-semibold uppercase tracking-wide text-[#9aa0a9]">
                {subtitle}
              </span>
            )}
            {tag && (
              <span className="rounded bg-[#17191e] px-1.5 py-0.5 font-mono text-[10.5px] font-bold text-white/85">
                {tag}
              </span>
            )}
          </div>
        )}
        {accent && <div className="mt-1.5 font-mono text-[12px] font-semibold text-[#e8b64c]">{accent}</div>}
      </div>
      {chips && <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">{chips}</div>}
    </div>
  </div>
);

/** Collapsible "Execution details" section. */
export const PanelDetails = ({
  title,
  open,
  onToggle,
  children,
}: {
  title: ReactNode;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) => (
  <div className="border-t border-white/[0.06]">
    <button
      type="button"
      onClick={onToggle}
      className="flex w-full items-center justify-between px-4 py-4 text-left sm:px-5"
      aria-expanded={open}
    >
      <span className="text-[15px] font-semibold text-white/95">{title}</span>
      <ChevronDown className={cx("text-white/70 transition-transform", open && "rotate-180")} />
    </button>
    {open && <div className="space-y-2 px-4 pb-4 sm:px-5">{children}</div>}
  </div>
);

export const PanelRow = ({ label, value }: { label: ReactNode; value: ReactNode }) => (
  <div className="flex items-start justify-between gap-4 border-b border-white/[0.04] pb-2 text-[12.5px] last:border-0">
    <span className="text-[#8b8f98]">{label}</span>
    <span className="text-right font-mono text-white/90">{value}</span>
  </div>
);

/** The reference's "Active | Pending" switch. */
export const PanelTabs = <T extends string>({
  tabs,
  value,
  onChange,
}: {
  tabs: { id: T; label: ReactNode; icon?: ReactNode; count?: number }[];
  value: T;
  onChange: (id: T) => void;
}) => (
  <PanelCard className="!rounded-[20px] p-1.5">
    <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}>
      {tabs.map((t) => {
        const active = t.id === value;
        return (
          <button
            key={t.id}
            type="button"
            onClick={() => onChange(t.id)}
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
              {t.icon}
              {t.label}
            </span>
            {t.count != null && (
              <span
                className={cx(
                  "flex h-7 min-w-7 shrink-0 items-center justify-center rounded-full px-2 font-mono text-[12px] font-black",
                  active ? "bg-[#e8b64c] text-[#1a1405]" : "bg-black text-white/90",
                )}
              >
                {t.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  </PanelCard>
);

export const PanelNotice = ({
  tone,
  children,
}: {
  tone: "gold" | "red" | "green";
  children: ReactNode;
}) => (
  <div
    className={cx(
      "rounded-2xl border px-4 py-3 text-[13px]",
      tone === "gold" && "border-[#e8b64c]/30 bg-[#2b2415]/60 text-[#f1dca8]",
      tone === "red" && "border-[#ef6b6b]/30 bg-[#2e1414]/60 text-[#f3b1b1]",
      tone === "green" && "border-[#4fd1a1]/30 bg-[#0f2a22]/60 text-[#aee9d3]",
    )}
  >
    {children}
  </div>
);

export const PanelEmpty = ({ title, body }: { title: ReactNode; body?: ReactNode }) => (
  <PanelCard className="px-6 py-12 text-center">
    <p className="text-[15px] font-semibold text-white/90">{title}</p>
    {body && <p className="mt-1 text-[13px] text-[#8b8f98]">{body}</p>}
  </PanelCard>
);

/** Page heading used above the panels. */
export const PanelPageHeading = ({
  kicker,
  title,
  children,
}: {
  kicker: ReactNode;
  title: ReactNode;
  children?: ReactNode;
}) => (
  <div className="text-center">
    <p className="font-mono text-[11px] font-bold uppercase tracking-[0.28em] text-[#e8b64c]">{kicker}</p>
    <h1 className="mt-2 text-3xl font-semibold text-white md:text-4xl">{title}</h1>
    {children && <p className="mx-auto mt-2 max-w-xl text-sm text-[#9aa0a9]">{children}</p>}
  </div>
);

export const CrownIcon = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={cx("h-5 w-5 shrink-0", className)}>
    <path d="m3 8 4.5 4L12 5l4.5 7L21 8l-2 11H5L3 8Z" strokeLinejoin="round" />
  </svg>
);

export const SwapIcon = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={cx("h-5 w-5 shrink-0", className)}>
    <path d="M7 7h13l-4-4M17 17H4l4 4" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const StackIcon = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={cx("h-5 w-5 shrink-0", className)}>
    <path d="m12 3 9 5-9 5-9-5 9-5Z" strokeLinejoin="round" />
    <path d="m3 13 9 5 9-5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const TrophyIcon = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={cx("h-5 w-5 shrink-0", className)}>
    <path d="M8 4h8v5a4 4 0 0 1-8 0V4Z" strokeLinejoin="round" />
    <path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8 20h8" strokeLinecap="round" />
  </svg>
);

/**
 * A one-line call to action in the card language — used for the migration
 * prompt on the dashboard, staking and rewards pages.
 */
export const PanelCallout = ({
  icon,
  kicker,
  chip,
  chipTone = "gold",
  title,
  body,
  ctaLabel,
  ctaHref,
  external = false,
  className,
}: {
  icon?: ReactNode;
  kicker: ReactNode;
  chip?: ReactNode;
  chipTone?: PanelChipTone;
  title: ReactNode;
  body?: ReactNode;
  ctaLabel: ReactNode;
  ctaHref: string;
  /** Leaves the app: plain anchor instead of a client-side route change. */
  external?: boolean;
  className?: string;
}) => {
  const ctaClass =
    "flex min-h-[48px] shrink-0 items-center justify-center rounded-xl bg-[#e8b64c] px-5 text-[14px] font-bold text-[#1a1405] transition hover:brightness-110";
  return (
    <PanelCard className={cx("!border-[#e8b64c]/25", className)}>
      <div className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div className="flex min-w-0 items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-[#2b2415] text-[#e8b64c]">
            {icon ?? <SwapIcon />}
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-[#e8b64c]">{kicker}</span>
              {chip && (
                <PanelChip tone={chipTone} className="!px-1.5 !py-0.5 !text-[10px]">
                  {chip}
                </PanelChip>
              )}
            </div>
            <p className="mt-1 text-[14px] font-semibold text-white">{title}</p>
            {body && <p className="mt-0.5 text-[12.5px] text-[#8b8f98]">{body}</p>}
          </div>
        </div>
        {external ? (
          <a href={ctaHref} className={ctaClass}>
            {ctaLabel}
          </a>
        ) : (
          <Link href={ctaHref} className={ctaClass}>
            {ctaLabel}
          </Link>
        )}
      </div>
    </PanelCard>
  );
};
