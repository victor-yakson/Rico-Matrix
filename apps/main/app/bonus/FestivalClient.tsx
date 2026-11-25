"use client";

import "./festival.css";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAccount } from "wagmi";
import { Header } from "../../components/Navigation/AppHeader";
import { ChristmasCountdown, Snowfall, useConfetti } from "../../components/Festival/Christmas";
import { ContactCard } from "../../components/Festival/ContactCard";
import { FestivalCta } from "../../components/Festival/FestivalCta";
import { Leaderboard } from "../../components/Festival/Leaderboard";
import { Marquee } from "../../components/Festival/Marquee";
import { MyReferrals } from "../../components/Festival/MyReferrals";
import { PrizeReel } from "../../components/Festival/PrizeReel";
import { RewardCard } from "../../components/Festival/RewardCard";
import { useFestivalActions } from "../../components/Festival/useFestivalActions";
import { dateOf, fmt, short, useNow } from "../../components/Festival/format";
import {
  MODE_NOTE,
  PROMO_STARTS_AT,
  QUALIFYING_TIER,
  REWARDS,
  applyTerms,
  type FestivalError,
  type FestivalMe,
  type FestivalMedia,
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

// Grand prize first, the same order as the reel, so the big iPhone tile leads the grid.
const PRIZE_ORDER = ["iphone", "rice", "oil", "rico"] as const;
const DEFAULT_PRIZES = PRIZE_ORDER.map((k) => REWARDS.find((r) => r.key === k)!);

const BATCH_NAME: Record<string, string> = { oil: "oil", rice: "rice", iphone: "iPhone", rico: "RICO" };

const stepsFor = (tier: number) => [
  { n: "01", icon: "🔗", text: "Share your link" },
  { n: "02", icon: "🤝", text: `Friends reach Package ${tier}` },
  { n: "03", icon: "🎁", text: "Claim your prize" },
];

export default function FestivalClient({ media }: { media: FestivalMedia }) {
  const { address } = useAccount();
  const queryClient = useQueryClient();
  const now = useNow();
  const { fire, layer } = useConfetti();

  // Phones get a sticky "get my link" button once the whole hero (reel included) has scrolled away above the screen.
  const heroRef = useRef<HTMLElement>(null);
  const [stickyCta, setStickyCta] = useState(false);
  useEffect(() => {
    const el = heroRef.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setStickyCta(!e.isIntersecting && e.boundingClientRect.top < 0));
    io.observe(el);
    return () => io.disconnect();
  }, []);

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

  // Whether the connected wallet has contact details on file (yes or no only; nothing is read back).
  const contactQuery = useQuery({
    queryKey: ["festival", "contact", address],
    queryFn: () => getJson<{ ok: true; saved: boolean }>(`/api/festival/contact?wallet=${address}`),
    enabled: Boolean(address),
  });
  const contactSaved = address ? (contactQuery.data?.saved ?? null) : null;

  const refresh = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ["festival"] });
  }, [queryClient]);
  const { busy, claim, record } = useFestivalActions(refresh, fire);

  const data = overview.data;
  // The owner can change the targets, supplies, batches and the qualifying package, so show the contract's live values.
  const tier = data?.config.qualifyingTier ?? QUALIFYING_TIER;
  const prizes = DEFAULT_PRIZES.map((p) => applyTerms(p, data?.rewards.find((r) => r.key === p.key)));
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
      <Snowfall />
      {layer}
      <div className="fx-aurora" aria-hidden="true">
        <i />
        <i />
        <i />
      </div>
      <div className="fx-grain" aria-hidden="true" />

      <main className="fx-main theme-shell min-h-[calc(100vh-4rem)] pb-32 md:pb-20">
        {/* ------------------------------------------------ hero */}
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <section ref={heroRef} className="grid items-center gap-9 pb-10 pt-8 sm:pt-12 lg:grid-cols-[1.05fr_1fr] lg:gap-12">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="fx-pill">🎄 Festival promo</span>
                <ChristmasCountdown />
              </div>
              <h1 className="fx-h1 mt-5">
                <span className="fx-grad-a">
                  Refer.
                  <br />
                  Win.
                </span>
                <br />
                <span className="fx-grad-b">Unwrap.</span>
              </h1>
              <p className="mt-5 max-w-md text-base text-white/70 sm:text-lg">Friends who reach Package {tier} turn into real prizes.</p>

              <div className="mt-7 flex flex-wrap items-center gap-3">
                <FestivalCta onCelebrate={fire} />
                <button type="button" onClick={fire} className="fx-btn fx-btn-glass hidden sm:inline-flex" aria-label="Pop confetti" title="Pop confetti">
                  🎉
                </button>
              </div>

              {data && (
                <p className="mt-6 text-sm text-white/55">
                  <b className="text-white">{fmt(data.totals.newLicenses)}</b> joined · <b className="text-white">{fmt(data.totals.qualifiedReferees)}</b> at Package {tier}
                </p>
              )}
            </div>

            <PrizeReel rewards={prizes} live={data?.rewards} config={data?.config} media={media} now={now} cta={<FestivalCta onCelebrate={fire} small primaryOnly />} />
          </section>
        </div>

        <Marquee />

        <div className="mx-auto mt-14 max-w-6xl space-y-16 px-4 sm:space-y-20 sm:px-6">
          {overview.isLoading && <p className="text-sm text-white/60">Reading the chain…</p>}
          {overview.isError && (
            <p className="rounded-2xl border border-rose-400/30 bg-rose-500/10 p-4 text-sm text-rose-200">
              {(overview.error as Error).message}{" "}
              <button type="button" onClick={() => void overview.refetch()} className="underline">
                Retry
              </button>
            </p>
          )}

          {/* ------------------------------------------------ how it works */}
          <section aria-label="How it works" className="grid gap-3 sm:grid-cols-3">
            {stepsFor(tier).map((s) => (
              <div key={s.n} className="fx-glass fx-reveal flex items-center gap-4 px-5 py-4 sm:flex-col sm:items-start sm:gap-3 sm:py-6">
                <span className="text-4xl font-bold leading-none tracking-tighter text-white/25">{s.n}</span>
                <span className="text-lg font-bold leading-tight text-white">
                  <span aria-hidden="true">{s.icon} </span>
                  {s.text}
                </span>
              </div>
            ))}
          </section>

          {data && (
            <>
              {/* ------------------------------------------------ prizes */}
              <section aria-labelledby="prizes">
                <div className="mb-5 flex items-end justify-between">
                  <h2 id="prizes" className="text-3xl font-bold tracking-tight text-white sm:text-4xl">
                    Prizes
                  </h2>
                  <span className="text-xs text-white/45 sm:hidden">Swipe →</span>
                </div>
                <div className="fx-bento">
                  {prizes.map((reward) => (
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
                      onCelebrate={fire}
                      needsContact={canAct && contactSaved === false}
                      onRecord={() => me && void record(me.referrals.filter((r) => r.qualifies && r.counted === false).map((r) => r.address))}
                    />
                  ))}
                </div>
                <p className="mt-4 text-xs text-white/40">
                  {data.contract ? (
                    <>
                      On-chain ·{" "}
                      <a href={`https://bscscan.com/address/${data.contract.address}`} target="_blank" rel="noreferrer" className="font-mono underline">
                        {short(data.contract.address)}
                      </a>
                      {data.contract.paused && " · paused"}
                    </>
                  ) : (
                    "Live from the franchise hub. Claims open when the promo contract is deployed."
                  )}
                </p>
              </section>

              {/* ------------------------------------------------ winner details */}
              <ContactCard address={address} saved={contactSaved} onChanged={() => void contactQuery.refetch()} />

              {/* ------------------------------------------------ waiting to be recorded */}
              {data.pending.count > 0 && (
                <section className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-amber-400/30 bg-amber-400/10 px-5 py-4">
                  <p className="text-sm text-amber-100">
                    <b>{fmt(data.pending.count)}</b> referrals are waiting to be recorded. Anyone can do it.
                  </p>
                  <button type="button" onClick={() => void record(data.pending.referees)} disabled={busy !== null || !address} title={address ? undefined : "Connect a wallet to record"} className="fx-btn fx-btn-primary fx-btn-sm disabled:opacity-50">
                    {busy === "record" ? "Recording…" : `Record ${fmt(Math.min(data.pending.count, data.pending.referees.length))}`}
                  </button>
                </section>
              )}

              {/* ------------------------------------------------ my progress */}
              <section aria-labelledby="progress" className="fx-glass fx-reveal p-5 sm:p-7">
                <h2 id="progress" className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
                  My progress
                </h2>
                <form onSubmit={submit} className="mt-4 flex flex-col gap-2.5 sm:flex-row">
                  <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Wallet address or license #" spellCheck={false} autoComplete="off" className="fx-input" aria-label="Wallet address or license id" />
                  <div className="flex gap-2.5">
                    <button type="submit" disabled={!draft.trim()} className="fx-btn fx-btn-primary flex-1 disabled:opacity-50 sm:flex-none">
                      Check
                    </button>
                    {picked && address && (
                      <button
                        type="button"
                        onClick={() => {
                          setPicked(null);
                          setDraft("");
                        }}
                        className="fx-btn fx-btn-glass"
                      >
                        Mine
                      </button>
                    )}
                  </div>
                </form>

                <div className="mt-5">
                  {!viewing && <p className="text-sm text-white/55">Connect your wallet or check any address.</p>}
                  {viewing && meQuery.isLoading && <p className="text-sm text-white/60">Reading referrals…</p>}
                  {viewing && meQuery.isError && <p className="text-sm text-rose-300">{(meQuery.error as Error).message}</p>}
                  {me && <MyReferrals me={me} contractLive={contractLive} canAct={Boolean(address)} busy={busy} tier={tier} onRecord={(list) => void record(list)} />}
                </div>
              </section>

              {/* ------------------------------------------------ leaderboard */}
              <section aria-labelledby="leaders" className="fx-glass fx-reveal p-5 sm:p-7">
                <h2 id="leaders" className="mb-4 text-2xl font-bold tracking-tight text-white sm:text-3xl">
                  Top referrers
                </h2>
                <Leaderboard
                  leaders={data.leaders}
                  onPick={(a) => {
                    setPicked(a);
                    setDraft(a);
                    document.getElementById("progress")?.scrollIntoView({ behavior: "smooth" });
                  }}
                />
              </section>

              {/* ------------------------------------------------ rules */}
              <details className="fx-glass group p-5 sm:p-7">
                <summary className="flex cursor-pointer list-none items-center justify-between text-xl font-bold tracking-tight text-white">
                  Rules
                  <span aria-hidden="true" className="text-2xl text-white/50 transition group-open:rotate-45">
                    +
                  </span>
                </summary>
                <ul className="mt-4 list-disc space-y-2 pl-5 text-sm text-white/70">
                  <li>
                    Only direct referrals count: sign-ups from {dateOf(PROMO_STARTS_AT)} (license #{fmt(data.config.firstLicenseId)} on) who reach Package {tier} {MODE_NOTE[data.config.mode]}.
                  </li>
                  <li>One claim per prize per wallet. Slots go first come, first served.</li>
                  <li>
                    Gifts release in batches: {prizes.filter((p) => p.firstBatch !== null).map((p) => `${BATCH_NAME[p.key]} at ${fmt(p.firstBatch ?? 0)}`).join(", ")} winners, then every{" "}
                    {prizes.filter((p) => p.batchSize !== null).map((p) => fmt(p.batchSize ?? 0)).join(", ")}.
                  </li>
                  <li>
                    RICO, oil and rice count until {dateOf(data.config.foodEndsAt)}. The iPhone counts until {dateOf(data.config.iphoneEndsAt)}.
                  </li>
                  <li>A referral counts once it is recorded on the promo contract. Record before the deadline.</li>
                  <li>Self-referrals and gaming get barred.</li>
                </ul>
              </details>
            </>
          )}

          <p className="pb-2 text-center text-sm text-white/45">Merry Christmas from RicoMatrix 🎄</p>
        </div>
      </main>

      {stickyCta && (
        <div className="fx-sticky md:hidden">
          <FestivalCta onCelebrate={fire} small primaryOnly />
        </div>
      )}
    </>
  );
}
