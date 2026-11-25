"use client";

import { useMemo, useState } from "react";
import { getAddress, isAddress, parseUnits } from "viem";
import {
  useAccount,
  useChainId,
  usePublicClient,
  useSwitchChain,
  useWriteContract,
} from "wagmi";
import { toast } from "sonner";
import {
  SEED_FIELDS,
  type AdminAction,
  type AdminContract,
  type AdminField,
} from "./adminConfig";

type Values = Record<string, string>;

const initialValues = (fields: AdminField[]): Values => {
  const values: Values = {};
  for (const field of fields) {
    if (field.kind === "seed") {
      for (const seedField of SEED_FIELDS) {
        values[`seed.${seedField.name}`] = seedField.defaultValue ?? "";
      }
    } else if (field.kind !== "fixed") {
      values[field.name] = field.defaultValue ?? "";
    }
  }
  return values;
};

const parseField = (field: AdminField, raw: unknown): unknown => {
  const text = typeof raw === "string" ? raw.trim() : String(raw ?? "").trim();
  switch (field.kind) {
    case "address":
      if (!isAddress(text)) throw new Error(`${field.label}: not a valid address`);
      return getAddress(text);
    case "addressList": {
      const items = text.split(/[\s,]+/).filter(Boolean);
      if (items.length === 0) throw new Error(`${field.label}: add at least one address`);
      return items.map((item) => {
        if (!isAddress(item)) throw new Error(`${field.label}: ${item} is not a valid address`);
        return getAddress(item);
      });
    }
    case "bool":
      return text === "true";
    case "uint": {
      if (!/^\d+$/.test(text)) throw new Error(`${field.label}: enter a whole number`);
      return field.small ? Number(text) : BigInt(text);
    }
    case "amount": {
      if (!/^\d+(\.\d+)?$/.test(text)) throw new Error(`${field.label}: enter an amount like 5 or 0.25`);
      return parseUnits(text, field.decimals ?? 18);
    }
    case "text":
      if (!text) throw new Error(`${field.label}: required`);
      return text;
    case "dateTime": {
      // "2027-01-31 23:59" (Nigerian time) or a full ISO date with its own offset; sent as unix seconds.
      const plain = /^(\d{4}-\d{2}-\d{2})(?:[ T](\d{2}:\d{2}(?::\d{2})?))?$/.exec(text);
      // Anything else must carry its own zone (Z or +01:00), so it can never be read in the browser's time zone.
      const hasZone = /(?:[zZ]|[+-]\d{2}:\d{2})$/.test(text);
      const iso = plain ? `${plain[1]}T${plain[2] ?? "23:59:59"}${plain[2]?.length === 5 ? ":00" : ""}+01:00` : hasZone ? text : "";
      const ms = Date.parse(iso);
      if (Number.isNaN(ms)) throw new Error(`${field.label}: enter a date like 2027-01-31 23:59`);
      return BigInt(Math.floor(ms / 1000));
    }
    default:
      throw new Error(`${field.label}: unsupported field`);
  }
};

const parseSeed = (source: Record<string, unknown>, prefix = "") => {
  const seed: Record<string, unknown> = {};
  for (const field of SEED_FIELDS) {
    const raw = source[`${prefix}${field.name}`] ?? field.defaultValue ?? "";
    seed[field.name] = parseField(field, raw);
  }
  return seed;
};

const buildArgs = (fields: AdminField[], values: Values): unknown[] => {
  const args: unknown[] = [];
  for (const field of fields) {
    if (field.kind === "fixed") {
      args.push(field.value);
    } else if (field.kind === "seed") {
      args.push(parseSeed(values, "seed."));
    } else if (field.kind === "seedBatch") {
      let items: unknown;
      try {
        items = JSON.parse(values[field.name] || "[]");
      } catch {
        throw new Error("Batch JSON could not be parsed");
      }
      if (!Array.isArray(items) || items.length === 0) {
        throw new Error("Batch JSON must be a non-empty array");
      }
      const holders: unknown[] = [];
      const seeds: unknown[] = [];
      items.forEach((item, index) => {
        if (!item || typeof item !== "object") {
          throw new Error(`Batch item ${index + 1} is not an object`);
        }
        const record = item as Record<string, unknown>;
        try {
          holders.push(
            parseField({ name: "licenseHolder", label: "licenseHolder", kind: "address" }, record.licenseHolder),
          );
          seeds.push(parseSeed(record));
        } catch (error) {
          throw new Error(`Batch item ${index + 1}: ${(error as Error).message}`);
        }
      });
      // seedBatchDirect(address[] licenseHolders, SnapshotSeed[] seeds)
      args.push(holders, seeds);
    } else {
      args.push(parseField(field, values[field.name]));
    }
  }
  return args;
};

const readableError = (error: unknown) => {
  const e = error as {
    shortMessage?: string;
    message?: string;
    cause?: { data?: { errorName?: string }; reason?: string };
  };
  const errorName = e?.cause?.data?.errorName;
  if (errorName) return `Reverted: ${errorName}`;
  if (e?.cause?.reason) return `Reverted: ${e.cause.reason}`;
  const message = e?.shortMessage || e?.message || "Transaction failed";
  if (message.includes("User rejected") || message.includes("denied")) {
    return "You cancelled the request in your wallet.";
  }
  return message.slice(0, 220);
};

const SEED_BATCH_EXAMPLE = JSON.stringify(
  [
    {
      licenseHolder: "0x…",
      v1Id: 2,
      referrer: "0x…",
      partnersCount: 0,
      t1EarnedHistoricalUSD: "0",
      t2EarnedHistoricalUSD: "0",
      t1CyclesHistorical: 0,
      t2CyclesHistorical: 0,
      royaltyClaimedHistoricalUSD: "0",
      royaltyPercentV2: 0,
      ricoHistoricalUSD: "0",
      t1UnlockedPackages: 1,
      t2UnlockedPackages: 1,
    },
  ],
  null,
  2,
);

const inputClass =
  "w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-600 focus:border-yellow-400 focus:outline-none disabled:opacity-50";

function FieldInput({
  field,
  name,
  value,
  onChange,
  disabled,
}: {
  field: AdminField;
  name: string;
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
}) {
  const id = `admin-${name}`;
  return (
    <label htmlFor={id} className="flex flex-col gap-1">
      <span className="text-xs font-medium text-slate-300">{field.label}</span>
      {field.kind === "bool" ? (
        <select
          id={id}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          disabled={disabled}
          className={inputClass}
        >
          <option value="true">Yes</option>
          <option value="false">No</option>
        </select>
      ) : field.kind === "addressList" || field.kind === "seedBatch" ? (
        <textarea
          id={id}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          disabled={disabled}
          rows={field.kind === "seedBatch" ? 10 : 4}
          placeholder={field.kind === "seedBatch" ? SEED_BATCH_EXAMPLE : "0x…"}
          className={`${inputClass} font-mono text-xs`}
          spellCheck={false}
        />
      ) : (
        <input
          id={id}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          disabled={disabled}
          placeholder={field.placeholder ?? (field.kind === "address" ? "0x…" : "")}
          inputMode={field.kind === "amount" || field.kind === "uint" ? "decimal" : undefined}
          className={`${inputClass} ${field.kind === "address" ? "font-mono text-xs" : ""}`}
          spellCheck={false}
          autoComplete="off"
        />
      )}
      {field.help && <span className="text-[0.7rem] text-slate-500">{field.help}</span>}
    </label>
  );
}

export function AdminActionForm({
  contract,
  action,
  canCall,
  onDone,
}: {
  contract: AdminContract;
  action: AdminAction;
  /** False when the connected wallet is not the contract's owner/admin. */
  canCall: boolean;
  onDone?: () => void;
}) {
  const { address } = useAccount();
  const walletChainId = useChainId();
  const { switchChainAsync } = useSwitchChain();
  const publicClient = usePublicClient({ chainId: contract.chainId });
  const { writeContractAsync } = useWriteContract();
  const [values, setValues] = useState<Values>(() => initialValues(action.fields));
  const [pending, setPending] = useState(false);
  const [lastHash, setLastHash] = useState<`0x${string}` | null>(null);

  const visibleFields = useMemo(
    () => action.fields.filter((field) => field.kind !== "fixed"),
    [action.fields],
  );

  const submit = async () => {
    const toastId = `admin-${contract.address}-${action.fn}`;
    try {
      if (!address || !publicClient) throw new Error("Connect your wallet first.");
      const args = buildArgs(action.fields, values);

      if (action.danger) {
        const ok = window.confirm(
          `${action.title}\n\n${action.fn}(${args
            .map((arg) => (typeof arg === "bigint" ? arg.toString() : JSON.stringify(arg, (_k, v) => (typeof v === "bigint" ? v.toString() : v))))
            .join(", ")})\n\nSend this transaction?`,
        );
        if (!ok) return;
      }

      setPending(true);
      setLastHash(null);
      if (walletChainId !== contract.chainId) {
        await switchChainAsync({ chainId: contract.chainId });
      }

      toast.loading("Checking the call…", { id: toastId });
      const { request } = await publicClient.simulateContract({
        address: contract.address,
        abi: contract.abi,
        functionName: action.fn as never,
        args: args as never,
        account: address,
      });

      toast.loading("Confirm in your wallet", { id: toastId });
      const hash = await writeContractAsync(request as never);
      setLastHash(hash);

      toast.loading("Waiting for confirmation…", { id: toastId });
      const receipt = await publicClient.waitForTransactionReceipt({ hash, confirmations: 1 });
      if (receipt.status !== "success") throw new Error("Transaction reverted on-chain.");

      toast.success(`${action.title}: done`, { id: toastId });
      onDone?.();
    } catch (error) {
      toast.error(action.title, { id: toastId, description: readableError(error) });
    } finally {
      setPending(false);
    }
  };

  const disabled = pending || !canCall;

  return (
    <form
      className="theme-panel-soft flex flex-col gap-3 rounded-2xl p-4"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <h4 className="text-sm font-semibold text-slate-50">{action.title}</h4>
          <code className="rounded bg-slate-900 px-1.5 py-0.5 text-[0.65rem] text-slate-400">
            {action.fn}
          </code>
          {action.danger && (
            <span className="rounded-full border border-red-500/40 px-2 py-0.5 text-[0.6rem] font-semibold uppercase tracking-wide text-red-300">
              Sensitive
            </span>
          )}
        </div>
        <p className="mt-1 text-xs text-slate-400">{action.description}</p>
      </div>

      {visibleFields.map((field) =>
        field.kind === "seed" ? (
          <fieldset key={field.name} className="grid gap-3 rounded-xl border border-slate-800 p-3 sm:grid-cols-2">
            <legend className="px-1 text-xs font-medium text-slate-400">{field.label}</legend>
            {SEED_FIELDS.map((seedField) => {
              const key = `seed.${seedField.name}`;
              return (
                <FieldInput
                  key={key}
                  field={seedField}
                  name={`${action.fn}-${key}`}
                  value={values[key] ?? ""}
                  onChange={(value) => setValues((prev) => ({ ...prev, [key]: value }))}
                  disabled={disabled}
                />
              );
            })}
          </fieldset>
        ) : (
          <FieldInput
            key={field.name}
            field={field}
            name={`${action.fn}-${field.name}`}
            value={values[field.name] ?? ""}
            onChange={(value) => setValues((prev) => ({ ...prev, [field.name]: value }))}
            disabled={disabled}
          />
        ),
      )}

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={disabled}
          className="rounded-xl bg-gradient-to-r from-yellow-400 to-amber-500 px-4 py-2 text-sm font-semibold text-black transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {pending ? "Sending…" : "Send transaction"}
        </button>
        {lastHash && (
          <a
            href={`https://bscscan.com/tx/${lastHash}`}
            target="_blank"
            rel="noreferrer"
            className="text-xs text-cyan-300 underline"
          >
            View on BscScan
          </a>
        )}
      </div>
    </form>
  );
}
