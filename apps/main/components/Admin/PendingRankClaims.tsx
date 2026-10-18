"use client";

import { useCallback, useEffect, useState } from "react";
import { formatUnits, parseAbiItem } from "viem";
import { usePublicClient, useWriteContract } from "wagmi";
import { toast } from "sonner";
import { FRANCHISE_CAREER_VAULT_FROM_BLOCK, franchiseCareerVaultContract } from "@rico-matrix/contracts";

const CHAIN_ID = 56;
/** Blocks per eth_getLogs request (RPC providers cap the range). */
const LOG_CHUNK = BigInt(50_000);
/** Without a configured deploy block, scan this many recent blocks. */
const FALLBACK_RANGE = BigInt(1_000_000);
const APPLIED = parseAbiItem(
  "event MilestoneApplied(address indexed user, uint8 indexed rankId, uint8 choice)",
);

type Pending = {
  user: `0x${string}`;
  rankId: number;
  choice: "CASH" | "PHYSICAL";
  appliedAt: number;
  usdtReward: string;
  ricoReward: string;
  eligible: boolean;
};

const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;

/**
 * Admin queue of rank applications still under review: finds MilestoneApplied events, keeps those whose
 * claim is still PENDING, and approves or rejects them in one click.
 */
export const PendingRankClaims = ({ canAct }: { canAct: boolean }) => {
  const client = usePublicClient({ chainId: CHAIN_ID });
  const { writeContractAsync } = useWriteContract();
  const [pending, setPending] = useState<Pending[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [reasons, setReasons] = useState<Record<string, string>>({});

  const vault = { ...franchiseCareerVaultContract, chainId: CHAIN_ID } as const;

  const load = useCallback(async () => {
    if (!client) return;
    setLoading(true);
    setError(null);
    try {
      const head = await client.getBlockNumber();
      let from = FRANCHISE_CAREER_VAULT_FROM_BLOCK > BigInt(0) ? FRANCHISE_CAREER_VAULT_FROM_BLOCK : head - FALLBACK_RANGE;
      const seen = new Map<string, { user: `0x${string}`; rankId: number }>();
      while (from <= head) {
        const to = from + LOG_CHUNK - BigInt(1) > head ? head : from + LOG_CHUNK - BigInt(1);
        const logs = await client.getLogs({ address: vault.address, event: APPLIED, fromBlock: from, toBlock: to });
        for (const log of logs) {
          const user = log.args.user as `0x${string}`;
          const rankId = Number(log.args.rankId);
          seen.set(`${user.toLowerCase()}-${rankId}`, { user, rankId });
        }
        from = to + BigInt(1);
      }

      const rows: Pending[] = [];
      for (const { user, rankId } of seen.values()) {
        const [claim, tier] = await Promise.all([
          client.readContract({ ...vault, functionName: "claims", args: [user, rankId] }) as Promise<
            readonly [number, number, bigint, bigint]
          >,
          client.readContract({ ...vault, functionName: "rankTiers", args: [rankId] }) as Promise<
            readonly [bigint, bigint, bigint, boolean]
          >,
        ]);
        if (Number(claim[1]) !== 1) continue; // 1 = PENDING
        const [, eligible] = (await client.readContract({
          ...vault,
          functionName: "getQualifiedPoints",
          args: [user, tier[0]],
        })) as readonly [bigint, boolean];
        rows.push({
          user,
          rankId,
          choice: Number(claim[0]) === 1 ? "PHYSICAL" : "CASH",
          appliedAt: Number(claim[2]),
          usdtReward: formatUnits(tier[1], 18),
          ricoReward: formatUnits(tier[2], 18),
          eligible,
        });
      }
      rows.sort((a, b) => a.appliedAt - b.appliedAt);
      setPending(rows);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load applications.");
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client]);

  useEffect(() => {
    // Defer one tick so the first load's state updates do not run inside the effect itself.
    void Promise.resolve().then(load);
  }, [load]);

  const act = async (row: Pending, approve: boolean) => {
    const key = `${row.user}-${row.rankId}`;
    const reason = reasons[key]?.trim() || "Not approved";
    try {
      setBusy(key);
      const hash = await writeContractAsync(
        approve
          ? { ...vault, functionName: "approveMilestoneClaim", args: [row.user, row.rankId] }
          : { ...vault, functionName: "rejectMilestoneClaim", args: [row.user, row.rankId, reason] },
      );
      toast.loading("Submitted", { id: key, description: `${hash.slice(0, 10)}…${hash.slice(-8)}` });
      const receipt = await client!.waitForTransactionReceipt({ hash, confirmations: 1 });
      if (receipt.status !== "success") throw new Error("Transaction reverted.");
      toast.success(approve ? `Rank ${row.rankId} approved for ${short(row.user)} — settle the reward offline` : `Rank ${row.rankId} rejected`, { id: key });
      await load();
    } catch (e) {
      const msg = (e as { shortMessage?: string })?.shortMessage || (e instanceof Error ? e.message : "Failed");
      toast.error(msg, { id: key, duration: 8_000 });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-slate-50">Rank applications under review</h3>
          <p className="mt-1 text-sm text-slate-400">
            Approving only records the rank on-chain; settle the cash or physical reward offline. Nothing is sent from the vault.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          disabled={loading}
          className="rounded-lg border border-slate-700 px-3 py-1.5 text-sm text-slate-200 hover:border-slate-500 disabled:opacity-50"
        >
          {loading ? "Loading…" : "Refresh"}
        </button>
      </div>

      {error && <p className="mt-3 text-sm text-red-400">{error}</p>}
      {!loading && !error && pending.length === 0 && (
        <p className="mt-4 text-sm text-slate-400">No applications waiting.</p>
      )}

      <ul className="mt-4 space-y-3">
        {pending.map((row) => {
          const key = `${row.user}-${row.rankId}`;
          return (
            <li key={key} className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="font-mono text-sm text-slate-100">
                  {row.user} · rank {row.rankId}
                </span>
                <span className="text-sm text-amber-300">
                  ${Number(row.usdtReward).toLocaleString()} USDT + {Number(row.ricoReward).toLocaleString()} RICO
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-400">
                {row.choice === "CASH" ? "Cash payout" : "Physical reward"} · applied{" "}
                {new Date(row.appliedAt * 1000).toLocaleString()} ·{" "}
                <span className={row.eligible ? "text-emerald-400" : "text-red-400"}>
                  {row.eligible ? "still eligible" : "no longer meets the target"}
                </span>
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <input
                  value={reasons[key] ?? ""}
                  onChange={(e) => setReasons((r) => ({ ...r, [key]: e.target.value }))}
                  placeholder="Reason if rejecting"
                  className="min-w-[200px] flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm text-slate-100"
                />
                <button
                  type="button"
                  disabled={!canAct || busy !== null}
                  onClick={() => void act(row, true)}
                  className="rounded-lg bg-emerald-500 px-3 py-1.5 text-sm font-semibold text-black disabled:opacity-50"
                >
                  {busy === key ? "…" : "Approve"}
                </button>
                <button
                  type="button"
                  disabled={!canAct || busy !== null}
                  onClick={() => void act(row, false)}
                  className="rounded-lg border border-red-500/60 px-3 py-1.5 text-sm font-semibold text-red-300 disabled:opacity-50"
                >
                  Reject
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
};
