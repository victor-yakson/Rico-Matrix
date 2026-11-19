"use client";

import { useCallback, useState, type ReactNode } from "react";
import { formatUnits, isAddress, type Address } from "viem";
import { usePublicClient } from "wagmi";
import {
  franchiseCareerVaultContract,
  franchiseFarmingVaultContract,
  franchiseHubContract,
  franchiseLensContract,
  franchiseMigratorContract,
  franchiseRoyaltyVaultContract,
} from "@rico-matrix/contracts";
import { useLegacyStats } from "../../hooks/useLegacyStats";
import { CopyButton } from "./CopyButton";

const CHAIN_ID = 56;
const ZERO = /^0x0{40}$/i;
const MAX_RANKS_READ = 20;
const CLAIM_STATUS = ["None", "Pending review", "Settled", "Rejected"] as const;
const CHOICES = ["Cash", "Physical"] as const;

type Tuple3 = readonly [bigint, Address, bigint];
type Summary = {
  id: bigint;
  referrer: Address;
  partnersCount: bigint;
  track1Unlocked: number;
  track2Unlocked: number;
  track1TotalEarnedUSD: bigint;
  track2TotalEarnedUSD: bigint;
  track1TotalCycles: bigint;
  track2TotalCycles: bigint;
  royaltyAvailableUSD: bigint;
  royaltyClaimedUSD: bigint;
  royaltyPercentOfPoolBps: bigint;
  ricoShouldHave: bigint;
  ricoSent: bigint;
  ricoPending: bigint;
  ricoLegacy: bigint;
};
type Dashboard = {
  totalFranchiseSize: bigint;
  cumulativeVolumeUSD: bigint;
  userTotalPoints: bigint;
  directLegsCount: bigint;
  generations: readonly { generation: number; licensesCount: bigint; volumeUSD: bigint }[];
};

type Report = {
  address: Address;
  licenseId: number;
  totalLicenses: number;
  referrer: Address | null;
  referrerId: number;
  partnersOnChain: number;
  summary: Summary | null;
  activeT1: boolean[];
  activeT2: boolean[];
  hubEarned: { t1: bigint | null; t2: bigint | null; unilevel: bigint | null };
  hubCycles: { t1: bigint | null; t2: bigint | null };
  royalty: { points: bigint; debt: bigint; unclaimed: bigint; totalClaimed: bigint; pending: bigint | null } | null;
  farming: { historical: bigint | null; claimed: bigint | null; expected: bigint | null; pending: bigint | null };
  migrated: boolean | null;
  career: {
    dashboard: Dashboard | null;
    legs: { address: Address; points: bigint }[];
    ranks: {
      id: number;
      target: bigint;
      usdtReward: bigint;
      ricoReward: bigint;
      active: boolean;
      qualified: bigint;
      eligible: boolean;
      status: number;
      choice: number;
      appliedAt: number;
      settledAt: number;
    }[];
  };
  track1Referrals: Address[];
  track2: { firstLevel: Address[]; secondLevel: Address[]; closedPart: Address | null };
};

const money = (v: bigint | null | undefined, digits = 2) =>
  v === null || v === undefined
    ? "—"
    : new Intl.NumberFormat("en-US", { maximumFractionDigits: digits }).format(Number(formatUnits(v, 18)));
const usd = (v: bigint | null | undefined) => (v === null || v === undefined ? "—" : `$${money(v)}`);
const rico = (v: bigint | null | undefined) => (v === null || v === undefined ? "—" : `${money(v, 4)} RICO`);
const int = (v: number | bigint | null | undefined) => (v === null || v === undefined ? "—" : Number(v).toLocaleString("en-US"));
const when = (unix: number) => (unix > 0 ? new Date(unix * 1000).toLocaleString() : "—");
const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;

const settle = async <T,>(p: Promise<T>): Promise<T | null> => {
  try {
    return await p;
  } catch {
    return null;
  }
};

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-slate-800/70 py-1.5 last:border-0">
      <dt className="text-xs text-slate-400">{label}</dt>
      <dd className="min-w-0 break-words text-right text-sm font-semibold text-slate-100">{children}</dd>
    </div>
  );
}

function Card({ title, children, wide = false }: { title: string; children: ReactNode; wide?: boolean }) {
  return (
    <section className={`theme-panel-soft rounded-2xl p-4 ${wide ? "lg:col-span-2" : ""}`}>
      <h3 className="mb-2 text-sm font-semibold text-yellow-300">{title}</h3>
      {children}
    </section>
  );
}

function Wallet({ address, onLookup }: { address: string; onLookup?: (a: string) => void }) {
  return (
    <span className="inline-flex items-center gap-2 font-mono text-xs">
      {onLookup ? (
        <button type="button" onClick={() => onLookup(address)} className="text-cyan-300 underline" title="Look up this wallet">
          {short(address)}
        </button>
      ) : (
        <a href={`https://bscscan.com/address/${address}`} target="_blank" rel="noreferrer" className="text-cyan-300 underline">
          {short(address)}
        </a>
      )}
      <CopyButton value={address} />
    </span>
  );
}

const WalletList = ({ list, onLookup }: { list: readonly string[]; onLookup: (a: string) => void }) =>
  list.length === 0 ? (
    <span className="text-slate-500">None</span>
  ) : (
    <span className="flex flex-wrap justify-end gap-x-3 gap-y-1">
      {list.map((a) => (
        <Wallet key={a} address={a} onLookup={onLookup} />
      ))}
    </span>
  );

/**
 * Admin lookup: paste a wallet (or a license id) and see everything the franchise contracts and the
 * legacy snapshot hold about it: license, referrer, earnings per track, royalty points, RICO, team and ranks.
 * Everything here is read straight from the chain in the admin's browser; nothing is stored.
 */
export function UserLookup() {
  const client = usePublicClient({ chainId: CHAIN_ID });
  const legacy = useLegacyStats();
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notRegistered, setNotRegistered] = useState<{ address: Address; totalLicenses: number } | null>(null);
  const [report, setReport] = useState<Report | null>(null);

  const search = useCallback(
    async (raw: string) => {
      const query = raw.trim();
      if (!client) {
        setError("The chain connection is not ready yet. Try again in a moment.");
        return;
      }
      setError(null);
      setReport(null);
      setNotRegistered(null);
      setLoading(true);
      try {
        const hub = franchiseHubContract;
        const lens = franchiseLensContract;
        const vault = franchiseCareerVaultContract;

        let address: Address;
        const idMatch = /^#?(\d{1,9})$/.exec(query);
        if (isAddress(query)) {
          address = query as Address;
        } else if (idMatch) {
          const a = (await client.readContract({ ...hub, functionName: "idToAddress", args: [BigInt(idMatch[1])] })) as Address;
          if (ZERO.test(a)) {
            setError(`No license has the id #${idMatch[1]}.`);
            return;
          }
          address = a;
        } else {
          setError("Enter a wallet address (0x…) or a license id (for example 1234).");
          return;
        }
        setInput(address);

        const [license, lastId] = await Promise.all([
          client.readContract({ ...hub, functionName: "licenses", args: [address] }) as Promise<Tuple3>,
          client.readContract({ ...hub, functionName: "lastLicenseId" }) as Promise<bigint>,
        ]);
        if (license[0] === BigInt(0)) {
          setNotRegistered({ address, totalLicenses: Number(lastId) });
          return;
        }

        const hasReferrer = !ZERO.test(license[1]);
        const maxRankRaw = await settle(client.readContract({ ...vault, functionName: "maxRankId" }));
        const maxRank = Math.min(Number(maxRankRaw ?? 0), MAX_RANKS_READ);

        const [
          referrerLicense,
          summary,
          active,
          t1Earned,
          t2Earned,
          unilevel,
          t1Cycles,
          t2Cycles,
          royaltyAcc,
          royaltyPending,
          historical,
          claimed,
          expected,
          farmPending,
          migrated,
          dashboard,
          legData,
          t1Tree,
          t2Tree,
        ] = await Promise.all([
          hasReferrer ? settle(client.readContract({ ...hub, functionName: "licenses", args: [license[1]] }) as Promise<Tuple3>) : Promise.resolve(null),
          settle(client.readContract({ ...lens, functionName: "getLicenseFullSummary", args: [address] }) as Promise<Summary>),
          settle(client.readContract({ ...lens, functionName: "getActivePackages", args: [address] }) as Promise<readonly [readonly boolean[], readonly boolean[]]>),
          settle(client.readContract({ ...hub, functionName: "trackEarnedUSD", args: [address, 1] }) as Promise<bigint>),
          settle(client.readContract({ ...hub, functionName: "trackEarnedUSD", args: [address, 2] }) as Promise<bigint>),
          settle(client.readContract({ ...hub, functionName: "totalUnilevelEarned", args: [address] }) as Promise<bigint>),
          settle(client.readContract({ ...hub, functionName: "historicalCycles", args: [address, 1] }) as Promise<bigint>),
          settle(client.readContract({ ...hub, functionName: "historicalCycles", args: [address, 2] }) as Promise<bigint>),
          settle(client.readContract({ ...franchiseRoyaltyVaultContract, functionName: "accounts", args: [address] }) as Promise<readonly [bigint, bigint, bigint, bigint]>),
          settle(client.readContract({ ...franchiseRoyaltyVaultContract, functionName: "viewPendingRoyalty", args: [address] }) as Promise<bigint>),
          settle(client.readContract({ ...franchiseFarmingVaultContract, functionName: "historicalRico", args: [address] }) as Promise<bigint>),
          settle(client.readContract({ ...franchiseFarmingVaultContract, functionName: "ricoClaimed", args: [address] }) as Promise<bigint>),
          settle(client.readContract({ ...franchiseFarmingVaultContract, functionName: "ricoExpected", args: [address] }) as Promise<bigint>),
          settle(client.readContract({ ...franchiseFarmingVaultContract, functionName: "viewPendingRewards", args: [address] }) as Promise<bigint>),
          settle(client.readContract({ ...franchiseMigratorContract, functionName: "isAccountMigrated", args: [address] }) as Promise<boolean>),
          settle(client.readContract({ ...vault, functionName: "getCareerDashboard", args: [address] }) as Promise<Dashboard>),
          settle(client.readContract({ ...vault, functionName: "getUserLegData", args: [address] }) as Promise<readonly [readonly Address[], readonly bigint[]]>),
          settle(client.readContract({ ...hub, functionName: "getTrack1Tree", args: [address, 1] }) as Promise<readonly [Address, readonly Address[], bigint]>),
          settle(
            client.readContract({ ...hub, functionName: "getTrack2Franchise", args: [address, 1] }) as Promise<
              readonly [Address, readonly Address[], readonly Address[], Address, bigint]
            >,
          ),
        ]);

        const ranks: Report["career"]["ranks"] = [];
        for (let id = 1; id <= maxRank; id++) {
          const tier = await settle(client.readContract({ ...vault, functionName: "rankTiers", args: [id] }) as Promise<readonly [bigint, bigint, bigint, boolean]>);
          if (!tier) continue;
          const [claim, qualified] = await Promise.all([
            settle(client.readContract({ ...vault, functionName: "claims", args: [address, id] }) as Promise<readonly [number, number, bigint, bigint]>),
            settle(client.readContract({ ...vault, functionName: "getQualifiedPoints", args: [address, tier[0]] }) as Promise<readonly [bigint, boolean]>),
          ]);
          ranks.push({
            id,
            target: tier[0],
            usdtReward: tier[1],
            ricoReward: tier[2],
            active: tier[3],
            qualified: qualified?.[0] ?? BigInt(0),
            eligible: qualified?.[1] ?? false,
            status: Number(claim?.[1] ?? 0),
            choice: Number(claim?.[0] ?? 0),
            appliedAt: Number(claim?.[2] ?? 0),
            settledAt: Number(claim?.[3] ?? 0),
          });
        }

        setReport({
          address,
          licenseId: Number(license[0]),
          totalLicenses: Number(lastId),
          referrer: hasReferrer ? license[1] : null,
          referrerId: referrerLicense ? Number(referrerLicense[0]) : 0,
          partnersOnChain: Number(license[2]),
          summary,
          activeT1: [...(active?.[0] ?? [])],
          activeT2: [...(active?.[1] ?? [])],
          hubEarned: { t1: t1Earned, t2: t2Earned, unilevel },
          hubCycles: { t1: t1Cycles, t2: t2Cycles },
          royalty: royaltyAcc
            ? { points: royaltyAcc[0], debt: royaltyAcc[1], unclaimed: royaltyAcc[2], totalClaimed: royaltyAcc[3], pending: royaltyPending }
            : null,
          farming: { historical, claimed, expected, pending: farmPending },
          migrated,
          career: {
            dashboard,
            legs: legData ? legData[0].map((leg, i) => ({ address: leg, points: legData[1][i] ?? BigInt(0) })) : [],
            ranks,
          },
          track1Referrals: [...(t1Tree?.[1] ?? [])],
          track2: {
            firstLevel: [...(t2Tree?.[1] ?? [])],
            secondLevel: [...(t2Tree?.[2] ?? [])],
            closedPart: t2Tree && !ZERO.test(t2Tree[3]) ? t2Tree[3] : null,
          },
        });
      } catch (e) {
        setError(`Could not read the chain: ${e instanceof Error ? e.message.split("\n")[0] : "unknown error"}`);
      } finally {
        setLoading(false);
      }
    },
    [client],
  );

  const legacyEntry = report ? legacy.data[report.address.toLowerCase()] : undefined;
  const legacyPartners = legacyEntry?.p ?? 0;
  const legacyRico = (() => {
    try {
      return legacyEntry?.r ? BigInt(legacyEntry.r) : BigInt(0);
    } catch {
      return BigInt(0);
    }
  })();

  const s = report?.summary;
  const totalEarned = s ? s.track1TotalEarnedUSD + s.track2TotalEarnedUSD : null;
  const tierList = (flags: boolean[]) => {
    // The contract's flag arrays are indexed by package number (index 0 is unused).
    const tiers = flags.map((on, i) => (on && i > 0 ? i : 0)).filter(Boolean);
    return tiers.length ? tiers.map((n) => `P${n}`).join(", ") : "None";
  };

  return (
    <div className="space-y-5">
      <form
        className="theme-panel-soft rounded-2xl p-4 sm:p-5"
        onSubmit={(e) => {
          e.preventDefault();
          void search(input);
        }}
      >
        <h2 className="text-lg font-semibold text-slate-50">User lookup</h2>
        <p className="mt-1 text-sm text-slate-400">
          Paste any wallet address (or a license id) to see everything on record for that user: license, referrer, earnings,
          royalty points, RICO, team and rank claims.
        </p>
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="0x… wallet address or license id"
            spellCheck={false}
            autoComplete="off"
            className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-950/60 px-3 py-2 font-mono text-sm text-slate-100 outline-none focus:border-yellow-400"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="rounded-lg bg-yellow-400 px-5 py-2 text-sm font-semibold text-black transition disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading ? "Reading chain…" : "Look up"}
          </button>
        </div>
        {error && <p className="mt-3 rounded-xl border border-rose-500/30 bg-rose-500/5 px-3 py-2 text-xs text-rose-200">{error}</p>}
      </form>

      {notRegistered && (
        <div className="theme-panel-soft rounded-2xl p-4 text-sm text-slate-300">
          <Wallet address={notRegistered.address} /> holds no license. {int(notRegistered.totalLicenses)} licenses exist in total.
          {legacy.data[notRegistered.address.toLowerCase()] && (
            <span className="mt-2 block text-xs text-amber-200">
              This wallet does appear in the legacy snapshot, so it may be a pre-v2.2 user who has not migrated yet.
            </span>
          )}
        </div>
      )}

      {report && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card title="Identity" wide>
            <dl>
              <Row label="Wallet">
                <Wallet address={report.address} />
              </Row>
              <Row label="License id">
                #{int(report.licenseId)} of {int(report.totalLicenses)}
              </Row>
              <Row label="Referrer">
                {report.referrer ? (
                  <span className="inline-flex flex-wrap items-center justify-end gap-2">
                    {report.referrerId > 0 && <span>#{int(report.referrerId)}</span>}
                    <Wallet address={report.referrer} onLookup={(a) => void search(a)} />
                  </span>
                ) : (
                  "None (root license)"
                )}
              </Row>
              <Row label="Migrated from older contracts">{report.migrated === null ? "—" : report.migrated ? "Yes" : "No"}</Row>
              <Row label="Last legacy package payment">{legacyEntry?.l ? when(legacyEntry.l) : "—"}</Row>
            </dl>
          </Card>

          <Card title="Referrals">
            <dl>
              <Row label="Partners (on-chain)">{int(report.partnersOnChain)}</Row>
              <Row label="Partners (legacy offset)">{int(legacyPartners)}</Row>
              <Row label="Partners (total shown to user)">{int(report.partnersOnChain + legacyPartners)}</Row>
              <Row label="Direct legs">{int(report.career.dashboard?.directLegsCount)}</Row>
              <Row label="Track 1 referrals">{int(report.track1Referrals.length)}</Row>
              <Row label="Track 2 first level / second level">
                {int(report.track2.firstLevel.length)} / {int(report.track2.secondLevel.length)}
              </Row>
            </dl>
          </Card>

          <Card title="Earnings">
            <dl>
              <Row label="Total earned (both tracks)">{usd(totalEarned)}</Row>
              <Row label="Track 1 earned">{usd(s?.track1TotalEarnedUSD ?? report.hubEarned.t1)}</Row>
              <Row label="Track 2 earned">{usd(s?.track2TotalEarnedUSD ?? report.hubEarned.t2)}</Row>
              <Row label="Unilevel earned">{usd(report.hubEarned.unilevel)}</Row>
              <Row label="Track 1 cycles">{int(s?.track1TotalCycles)}</Row>
              <Row label="Track 2 cycles">{int(s?.track2TotalCycles)}</Row>
              <Row label="Historical cycles (T1 / T2)">
                {int(report.hubCycles.t1)} / {int(report.hubCycles.t2)}
              </Row>
            </dl>
          </Card>

          <Card title="Packages">
            <dl>
              <Row label="Track 1 highest unlocked">{s ? `P${s.track1Unlocked}` : "—"}</Row>
              <Row label="Track 2 highest unlocked">{s ? `P${s.track2Unlocked}` : "—"}</Row>
              <Row label="Track 1 active packages">{tierList(report.activeT1)}</Row>
              <Row label="Track 2 active packages">{tierList(report.activeT2)}</Row>
            </dl>
          </Card>

          <Card title="Royalty">
            <dl>
              <Row label="Royalty points">{report.royalty ? int(report.royalty.points) : "—"}</Row>
              <Row label="Share of royalty pool">{s ? `${(Number(s.royaltyPercentOfPoolBps) / 100).toFixed(2)}%` : "—"}</Row>
              <Row label="Claimable now">{usd(s?.royaltyAvailableUSD)}</Row>
              <Row label="Pending (vault view)">{usd(report.royalty?.pending)}</Row>
              <Row label="Unclaimed rewards">{usd(report.royalty?.unclaimed)}</Row>
              <Row label="Total claimed">{usd(s?.royaltyClaimedUSD ?? report.royalty?.totalClaimed)}</Row>
              <Row label="Debt">{report.royalty ? money(report.royalty.debt, 6) : "—"}</Row>
            </dl>
          </Card>

          <Card title="RICO tokens">
            <dl>
              <Row label="Total entitled (on-chain)">{rico(s?.ricoShouldHave)}</Row>
              <Row label="Sent">{rico(s?.ricoSent ?? report.farming.claimed)}</Row>
              <Row label="Pending">{rico(s?.ricoPending ?? report.farming.pending)}</Row>
              <Row label="Expected (farming vault)">{rico(report.farming.expected)}</Row>
              <Row label="Imported history (on-chain)">{rico(s?.ricoLegacy ?? report.farming.historical)}</Row>
              <Row label="Received on older versions (legacy file)">{rico(legacyRico)}</Row>
            </dl>
          </Card>

          <Card title="Team & career" wide>
            {report.career.dashboard ? (
              <>
                <dl className="grid gap-x-8 sm:grid-cols-2">
                  <Row label="Team size">{int(report.career.dashboard.totalFranchiseSize)}</Row>
                  <Row label="Team volume">{usd(report.career.dashboard.cumulativeVolumeUSD)}</Row>
                  <Row label="Career points">{int(Number(formatUnits(report.career.dashboard.userTotalPoints, 18)))}</Row>
                  <Row label="Direct legs">{int(report.career.dashboard.directLegsCount)}</Row>
                </dl>
                {report.career.dashboard.generations.some((g) => g.licensesCount > BigInt(0)) && (
                  <div className="mt-3 overflow-x-auto">
                    <table className="w-full text-left text-xs text-slate-300">
                      <thead className="text-slate-500">
                        <tr>
                          <th className="py-1 pr-4">Generation</th>
                          <th className="py-1 pr-4">Licenses</th>
                          <th className="py-1">Volume</th>
                        </tr>
                      </thead>
                      <tbody>
                        {report.career.dashboard.generations
                          .filter((g) => g.licensesCount > BigInt(0))
                          .map((g) => (
                            <tr key={g.generation} className="border-t border-slate-800/70">
                              <td className="py-1 pr-4">{g.generation}</td>
                              <td className="py-1 pr-4">{int(g.licensesCount)}</td>
                              <td className="py-1">{usd(g.volumeUSD)}</td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </>
            ) : (
              <p className="text-sm text-slate-500">The career vault returned nothing for this wallet.</p>
            )}
          </Card>

          <Card title="Rank claims" wide>
            {report.career.ranks.length === 0 ? (
              <p className="text-sm text-slate-500">No ranks are configured.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs text-slate-300">
                  <thead className="text-slate-500">
                    <tr>
                      <th className="py-1 pr-4">Rank</th>
                      <th className="py-1 pr-4">Target</th>
                      <th className="py-1 pr-4">Qualified</th>
                      <th className="py-1 pr-4">Eligible</th>
                      <th className="py-1 pr-4">Status</th>
                      <th className="py-1 pr-4">Choice</th>
                      <th className="py-1 pr-4">Applied</th>
                      <th className="py-1">Settled</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.career.ranks.map((r) => (
                      <tr key={r.id} className="border-t border-slate-800/70">
                        <td className="py-1 pr-4">{r.id}</td>
                        <td className="py-1 pr-4">{usd(r.target)}</td>
                        <td className="py-1 pr-4">{usd(r.qualified)}</td>
                        <td className="py-1 pr-4">{r.eligible ? "Yes" : "No"}</td>
                        <td className="py-1 pr-4">{CLAIM_STATUS[r.status] ?? r.status}</td>
                        <td className="py-1 pr-4">{r.status === 0 ? "—" : (CHOICES[r.choice] ?? r.choice)}</td>
                        <td className="py-1 pr-4">{when(r.appliedAt)}</td>
                        <td className="py-1">{when(r.settledAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <Card title="Direct legs (team points per leg)" wide>
            {report.career.legs.length === 0 ? (
              <p className="text-sm text-slate-500">No direct legs yet.</p>
            ) : (
              <dl>
                {report.career.legs.map((leg) => (
                  <Row key={leg.address} label={`Share ${totalLegShare(leg.points, report.career.legs)}`}>
                    <span className="inline-flex flex-wrap items-center justify-end gap-3">
                      <span>{usd(leg.points)}</span>
                      <Wallet address={leg.address} onLookup={(a) => void search(a)} />
                    </span>
                  </Row>
                ))}
              </dl>
            )}
          </Card>

          <Card title="Track downline wallets" wide>
            <dl>
              <Row label="Track 1 referrals">
                <WalletList list={report.track1Referrals} onLookup={(a) => void search(a)} />
              </Row>
              <Row label="Track 2 first level">
                <WalletList list={report.track2.firstLevel} onLookup={(a) => void search(a)} />
              </Row>
              <Row label="Track 2 second level">
                <WalletList list={report.track2.secondLevel} onLookup={(a) => void search(a)} />
              </Row>
              <Row label="Track 2 closed part">
                {report.track2.closedPart ? <Wallet address={report.track2.closedPart} onLookup={(a) => void search(a)} /> : "None"}
              </Row>
            </dl>
          </Card>
        </div>
      )}
    </div>
  );
}

function totalLegShare(points: bigint, legs: { points: bigint }[]) {
  const total = legs.reduce((sum, l) => sum + l.points, BigInt(0));
  if (total === BigInt(0)) return "0%";
  return `${((Number(points) / Number(total)) * 100).toFixed(1)}%`;
}
