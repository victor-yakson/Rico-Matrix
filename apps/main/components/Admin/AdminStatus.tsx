"use client";

import { formatUnits } from "viem";
import type { StatusRead } from "./adminConfig";
import { CopyButton } from "./CopyButton";

const ZERO = "0x0000000000000000000000000000000000000000";

const formatNumber = (value: number, maxDigits = 2) =>
  new Intl.NumberFormat("en-US", { maximumFractionDigits: maxDigits }).format(value);

export const formatStatusValue = (read: StatusRead, value: unknown): string => {
  if (value === undefined || value === null) return "—";
  switch (read.format) {
    case "address":
      return String(value).toLowerCase() === ZERO ? "Not set" : String(value);
    case "bool":
      return value ? "Yes" : "No";
    case "usd":
      return `$${formatNumber(Number(formatUnits(BigInt(value as bigint), 18)))}`;
    case "rico":
      return `${formatNumber(Number(formatUnits(BigInt(value as bigint), 18)))} RICO`;
    case "rate":
      // ricoRateBps / RATE_DIVISOR (100) = RICO per $1
      return `${formatNumber(Number(value) / 100)} RICO`;
    case "date":
      return new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Lagos", dateStyle: "medium", timeStyle: "short" }).format(
        new Date(Number(value) * 1000),
      ) + " (Lagos)";
    case "bps":
      return `${formatNumber(Number(value) / 100)}%`;
    default:
      return typeof value === "bigint" ? value.toString() : String(value);
  }
};

export function AdminStatus({
  reads,
  results,
  loading,
}: {
  reads: StatusRead[];
  results: readonly { status: string; result?: unknown }[] | undefined;
  loading: boolean;
}) {
  return (
    <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
      {reads.map((read, index) => {
        const entry = results?.[index];
        const text = loading
          ? "…"
          : entry?.status === "success"
            ? formatStatusValue(read, entry.result)
            : "Read failed";
        const copyable =
          read.format === "address" && /^0x[0-9a-fA-F]{40}$/.test(text);
        return (
          <div
            key={`${read.label}-${index}`}
            className="flex min-w-0 items-baseline justify-between gap-3 border-b border-slate-800/80 py-1.5"
          >
            <dt className="shrink-0 text-xs text-slate-400">{read.label}</dt>
            <dd className="flex min-w-0 items-center justify-end gap-1.5">
              <span
                className={`min-w-0 truncate text-right text-xs text-slate-100 ${
                  read.format === "address" ? "font-mono" : "font-semibold"
                }`}
                title={text}
              >
                {text}
              </span>
              {copyable && <CopyButton value={text} label={read.label} />}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
