"use client";

import { useCallback, useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAccount } from "wagmi";
import { Header } from "../../components/Navigation/AppHeader";
import { Leaderboard } from "../../components/Festival/Leaderboard";
import { MyReferrals } from "../../components/Festival/MyReferrals";
import { RewardCard } from "../../components/Festival/RewardCard";
import { useFestivalActions } from "../../components/Festival/useFestivalActions";
import { dateOf, fmt, short, useNow } from "../../components/Festival/format";
import {
  MODE_NOTE,
  PROMO_STARTS_AT,
  QUALIFYING_TIER,
  REWARDS,
  type FestivalError,
  type FestivalMe,
  type FestivalOverview,
} from "../../lib/festival";

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  const json = (await res.json()) as T | FestivalError;
  if (!res.ok || (json as FestivalError).ok === false) {
    throw new Error((json as FestivalError).error ?? "The request failed.");
  }
  return json as T;
}

const queryFor = (viewing: string) => (/^0x/i.test(viewing) ? `address=${encodeURIComponent(viewing)}` : `id=${encodeURIComponent(viewing.replace(/^#/, ""))}`);

const FIELD =
  "min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-950/60 px-3 py-2.5 font-mono text-sm text-slate-100 outline-none placeholder:text-slate-500 focus:border-yellow-400";

export default function FestivalClient() {
  const { address } = useAccount();
  const queryClient = useQueryClient();
  const now = useNow();

  // Whatever the visitor typed or picked; otherwise their connected wallet.
  const [picked, setPicked] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const viewing = picked ?? address ?? null;

  const overview = useQuery({
    queryKey: ["festival", "overview"],
    queryFn: () => getJson<FestivalOverview>("/api/festival"),
    refetchInterval: 60_000,
  });
  const meQuery = useQuery({
    queryKey: ["festival", "me", viewing],
    queryFn: () => getJson<FestivalMe>(`/api/festival?${queryFor(viewing as string)}`),
    enabled: Boolean(viewing),
    refetchInterval: 60_000,
    retry: false,
  });

  const refresh = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ["festival"] });
  }, [queryClient]);
  const { busy, claim, record } = useFestivalActions(refresh);

  const data = overview.data;
  const me = meQuery.data ?? null;
  const contractLive = Boolean(data?.contract);
  const canAct = Boolean(address && me && me.address.toLowerCase() === address.toLowerCase());

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const v = draft.trim();
    if (v) setPicked(v);
  };

  return (
    <>
      <Header />
      <main className="theme-shell min-h-[calc(100vh-4rem)] px-4 py-8 sm:px-6">
        <div className="mx-auto max-w-6xl space-y-8">
          {/* ------------------------------------------------ hero */}
          <section>
            <p className="theme-kicker mb-2">Festival promo</p>
            <h1 className="theme-title text-3xl md:text-5xl">Refer friends. Win real prizes.</h1>
            <p className="theme-copy mt-3 max-w-3xl text-sm md:text-base">
              Bring in people who sign up and reach Package {QUALIFYING_TIER}, and win RICO, food, a T-shirt or an iPhone 18 Pro Max. Every referral is
              read from BNB Smart Chain, so the numbers below are the numbers that count.
            </p>
            {data && (
              <div className="mt-4 flex flex-wrap gap-2 text-xs">
                <span className="rounded-full border border-yellow-500/40 px-3 py-1.5 text-yellow-200">
                  RICO, oil and rice: until {dateOf(data.config.foodEndsAt)}
                </span>
                <span className="rounded-full border border-yellow-500/40 px-3 py-1.5 text-yellow-200">
                  iPhone: until {dateOf(data.config.iphoneEndsAt)}
                </span>
              </div>
            )}
          </section>

          {overview.isLoading && <div className="theme-panel-soft rounded-2xl p-4 text-sm text-slate-300">Reading the chain…</div>}
          {overview.isError && (
            <div className="rounded-2xl border border-rose-500/30 bg-rose-500/5 p-4 text-sm text-rose-200">
              {(overview.error as Error).message}{" "}
              <button type="button" onClick={() => void overview.refetch()} className="underline">
                Try again
              </button>
            </div>
          )}

          {data && (
            <>
              {/* ------------------------------------------------ status */}
              <section className="grid items-start gap-4 lg:grid-cols-[2fr_1fr]">
                <div className="theme-panel-soft rounded-2xl p-4 text-sm text-slate-300">
                  {data.contract ? (
                    <>
                      <p>
                        Tracked on-chain by the promo contract{" "}
                        <a href={`https://bscscan.com/address/${data.contract.address}`} target="_blank" rel="noreferrer" className="font-mono text-xs text-cyan-300 underline">
                          {short(data.contract.address)}
                        </a>
                        . It holds {fmt(Math.round(Number(data.contract.ricoBalance)))} RICO for claims
                        {Number(data.contract.ricoOwed) > 0 ? `, of which ${fmt(Math.round(Number(data.contract.ricoOwed)))} is already owed to eligible users` : ""}.
                      </p>
                      {data.contract.paused && <p className="mt-2 text-amber-300">The promo is paused. Recording and claims are switched off for now.</p>}
                    </>
                  ) : (
                    <p>
                      The promo contract is not live yet, so these numbers are worked out directly from the franchise hub. Recording and claim buttons switch on
                      as soon as the contract is deployed.
                    </p>
                  )}
                  <p className="mt-2 text-xs text-slate-500">
                    Counting started on {dateOf(PROMO_STARTS_AT)}. Only people who signed up from then (license #{fmt(data.config.firstLicenseId)} on) count, and
                    only once they reach Package {QUALIFYING_TIER} {MODE_NOTE[data.config.mode]}. Earlier sign-ups, even under an existing referrer, do not.
                  </p>
                </div>
                <dl className="grid grid-cols-3 gap-3 lg:grid-cols-1">
                  {[
                    ["Sign-ups since start", data.totals.newLicenses],
                    ["Reached Package 5", data.totals.qualifiedReferees],
                    ["Referrers in the race", data.totals.referrers],
                  ].map(([k, v]) => (
                    <div key={k as string} className="theme-panel-soft rounded-2xl px-4 py-3">
                      <dt className="text-[0.65rem] font-semibold uppercase tracking-[0.14em] text-slate-500">{k}</dt>
                      <dd className="mt-0.5 text-xl font-semibold text-slate-50">{fmt(v as number)}</dd>
                    </div>
                  ))}
                </dl>
              </section>

              {/* ------------------------------------------------ prizes */}
              <section aria-labelledby="prizes">
                <h2 id="prizes" className="mb-4 text-xl font-semibold text-slate-50">
                  The prizes
                </h2>
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                  {REWARDS.map((reward) => (
                    <RewardCard
                      key={reward.key}
                      reward={reward}
                      live={data.rewards.find((r) => r.key === reward.key)}
                      config={data.config}
                      me={me}
                      mine={me?.rewards.find((r) => r.key === reward.key)}
                      canAct={canAct}
                      contractLive={contractLive}
                      busy={busy}
                      now={now}
                      onClaim={(r) => void claim(r)}
                      onRecord={() => me && void record(me.referrals.filter((r) => r.qualifies && r.counted === false).map((r) => r.address))}
                    />
                  ))}
                </div>
              </section>

              {/* ------------------------------------------------ my progress */}
              <section aria-labelledby="progress" className="theme-panel-soft rounded-2xl p-4 sm:p-5">
                <h2 id="progress" className="text-xl font-semibold text-slate-50">
                  Your progress
                </h2>
                <p className="mt-1 text-sm text-slate-400">
                  {address
                    ? "Showing your connected wallet. You can also look up any wallet address or license id."
                    : "Connect a wallet, or look up any wallet address or license id to see its referrals."}
                </p>
                <form onSubmit={submit} className="mt-3 flex flex-col gap-2 sm:flex-row">
                  <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="0x… wallet address or license id" spellCheck={false} autoComplete="off" className={FIELD} aria-label="Wallet address or license id" />
                  <button type="submit" disabled={!draft.trim()} className="rounded-lg bg-yellow-400 px-5 py-2.5 text-sm font-semibold text-black transition disabled:opacity-50">
                    Look up
                  </button>
                  {picked && address && (
                    <button type="button" onClick={() => { setPicked(null); setDraft(""); }} className="rounded-lg border border-slate-700 px-4 py-2.5 text-sm font-semibold text-slate-200 transition hover:border-yellow-400">
                      My wallet
                    </button>
                  )}
                </form>

                <div className="mt-5">
                  {!viewing && <p className="text-sm text-slate-400">Connect your wallet or enter an address to see where you stand.</p>}
                  {viewing && meQuery.isLoading && <p className="text-sm text-slate-300">Reading referrals…</p>}
                  {viewing && meQuery.isError && <p className="text-sm text-rose-300">{(meQuery.error as Error).message}</p>}
                  {me && <MyReferrals me={me} contractLive={contractLive} canAct={Boolean(address)} busy={busy} onRecord={(list) => void record(list)} />}
                </div>
              </section>

              {/* ------------------------------------------------ everyone waiting to be recorded */}
              {data.pending.count > 0 && (
                <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/5 p-4">
                  <p className="min-w-0 text-sm text-amber-100">
                    {fmt(data.pending.count)} qualified {data.pending.count === 1 ? "referral is" : "referrals are"} waiting to be recorded on-chain across all
                    users. Recording is open to anyone and helps every referrer beat the deadline.
                  </p>
                  <button
                    type="button"
                    onClick={() => void record(data.pending.referees)}
                    disabled={busy !== null || !address}
                    title={address ? undefined : "Connect a wallet to record"}
                    className="shrink-0 rounded-lg bg-yellow-400 px-4 py-2 text-sm font-semibold text-black transition disabled:opacity-50"
                  >
                    {busy === "record" ? "Recording…" : `Record ${fmt(Math.min(data.pending.count, data.pending.referees.length))}`}
                  </button>
                </section>
              )}

              {/* ------------------------------------------------ leaderboard */}
              <section aria-labelledby="leaders" className="theme-panel-soft rounded-2xl p-4 sm:p-5">
                <h2 id="leaders" className="mb-3 text-xl font-semibold text-slate-50">
                  Leading referrers
                </h2>
                <Leaderboard
                  leaders={data.leaders}
                  contractLive={contractLive}
                  onPick={(a) => {
                    setPicked(a);
                    setDraft(a);
                    document.getElementById("progress")?.scrollIntoView({ behavior: "smooth" });
                  }}
                />
              </section>

              {/* ------------------------------------------------ rules */}
              <section aria-labelledby="rules" className="theme-panel-soft rounded-2xl p-4 sm:p-5">
                <h2 id="rules" className="mb-3 text-xl font-semibold text-slate-50">
                  How it works
                </h2>
                <ul className="list-disc space-y-2 pl-5 text-sm text-slate-300">
                  <li>
                    Only your <b>direct</b> referrals count: people who signed up with your link and reach Package {QUALIFYING_TIER} {MODE_NOTE[data.config.mode]}.
                    The count starts from zero on {dateOf(PROMO_STARTS_AT)}: sign-ups before license #{fmt(data.config.firstLicenseId)} and migrated legacy wallets never count, however long you have been referring.
                  </li>
                  <li>Each prize is claimed once per wallet, for life. One wallet can win every prize it qualifies for.</li>
                  <li>Prizes go out in batches. A batch is released the moment enough users are eligible, with no manual step. First batch at 50 eligible for oil, 20 for rice and a T-shirt, 2 for the iPhone; after that every 250, 100 and 50.</li>
                  <li>Supply is limited: 1,500 vegetable oils (5 L), 500 rice and T-shirt packs and 150 iPhones. Slots go in the order people reach their target.</li>
                  <li>
                    RICO, oil and rice count referrals up to {dateOf(data.config.foodEndsAt)}. The iPhone keeps counting until {dateOf(data.config.iphoneEndsAt)}.
                    After an incentive ends, the team can release its last partly filled batch.
                  </li>
                  <li>
                    The chain has no sign-up dates, so a referral counts when it is <b>recorded</b> on the promo contract. Record your referrals before a deadline; anyone can do it for you.
                  </li>
                  <li>The 100 RICO is paid straight from the promo contract. The other prizes are claimed on-chain and then delivered by the RicoMatrix team.</li>
                  <li>Wallets caught referring themselves or gaming the count can be barred from the promo.</li>
                </ul>
              </section>
            </>
          )}
        </div>
      </main>
    </>
  );
}
