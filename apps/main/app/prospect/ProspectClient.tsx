"use client";

import { useState } from "react";
import { toast } from "sonner";
import { useAccount, useSignMessage } from "wagmi";
import { Header } from "../../components/Navigation/AppHeader";
import { LeadForm, type LeadFormValues } from "../../components/Leads/LeadForm";
import { useGatedConnect } from "../../components/Leads/LeadGate";
import { LEAD_ACTIONS, leadMessage, signableFields, type MemberLead } from "../../lib/leads";
import { LEAD_STATUSES } from "../../lib/leadData";
import { postJson, walletErrorMessage } from "../../lib/leadsClient";

type Tab = "submit" | "mine";

const statusLabel = (k: string) => LEAD_STATUSES.find((s) => s.key === k)?.label ?? k;
const STATUS_TONE: Record<string, string> = {
  new_lead: "border-sky-400/40 text-sky-200",
  contacted: "border-amber-400/40 text-amber-200",
  qualified: "border-violet-400/40 text-violet-200",
  onboarding: "border-fuchsia-400/40 text-fuchsia-200",
  converted: "border-emerald-400/40 text-emerald-200",
  lost: "border-slate-500/50 text-slate-400",
};
const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
const daysLeft = (iso: string | null) => (iso ? Math.max(0, Math.ceil((Date.parse(iso) - Date.now()) / 86_400_000)) : 0);

export default function ProspectClient() {
  const { address } = useAccount();
  const { signMessageAsync } = useSignMessage();
  const connect = useGatedConnect();
  const [tab, setTab] = useState<Tab>("submit");
  const [formKey, setFormKey] = useState(0);
  const [outcome, setOutcome] = useState<{ tone: "ok" | "info"; text: string } | null>(null);
  const [mine, setMine] = useState<{ leads: MemberLead[]; converted: number } | null>(null);
  const [loading, setLoading] = useState(false);
  const [mineError, setMineError] = useState<string | null>(null);

  const submit = async (values: LeadFormValues) => {
    if (!address) return { error: "Connect your wallet first." };
    try {
      const issuedAt = Date.now();
      const { ref, website, consent, ...fields } = values;
      void ref;
      const signature = await signMessageAsync({ message: await leadMessage(LEAD_ACTIONS.prospect, address, issuedAt, signableFields(fields)) });
      const res = await postJson<{ created: boolean; duplicate: boolean; held: boolean; lockedUntil: string | null }>("/api/prospects", {
        ...fields,
        website,
        consent,
        wallet: address,
        issuedAt,
        signature,
      });
      if (!res.ok) return { error: res.error, field: res.field };
      const d = res.data;
      if (d.created) setOutcome({ tone: "ok", text: `Sent to the closing team. You hold the referral credit for 30 days (${daysLeft(d.lockedUntil)} days left).` });
      else if (d.held) setOutcome({ tone: "ok", text: `This person was already in the system, and the referral credit is yours for ${daysLeft(d.lockedUntil)} more days.` });
      else setOutcome({ tone: "info", text: "This person is already in the system under another member's 30-day referral lock, so the credit stays with them." });
      toast.success(d.created ? "Prospect submitted" : "Already in the system");
      setFormKey((k) => k + 1); // a fresh form for the next prospect
    } catch (e) {
      return { error: walletErrorMessage(e) };
    }
  };

  const loadMine = async () => {
    if (!address) return;
    setLoading(true);
    setMineError(null);
    try {
      const issuedAt = Date.now();
      const signature = await signMessageAsync({ message: await leadMessage(LEAD_ACTIONS.mine, address, issuedAt) });
      const res = await postJson<{ leads: MemberLead[]; converted: number }>("/api/prospects/mine", { wallet: address, issuedAt, signature });
      if (!res.ok) throw new Error(res.error);
      setMine({ leads: res.data.leads, converted: res.data.converted });
    } catch (e) {
      setMineError(walletErrorMessage(e));
    } finally {
      setLoading(false);
    }
  };

  const tabBtn = (t: Tab, label: string) => (
    <button type="button" onClick={() => setTab(t)} className={`rounded-full border px-4 py-2 text-sm font-semibold transition ${tab === t ? "border-amber-300 bg-amber-300 text-black" : "border-white/15 text-white/70 hover:border-amber-300/60"}`}>
      {label}
    </button>
  );

  return (
    <>
      <Header />
      <main className="theme-shell min-h-[calc(100vh-4rem)] px-4 py-8 sm:px-6">
        <div className="mx-auto max-w-3xl space-y-6">
          <div>
            <p className="theme-kicker mb-2">For members</p>
            <h1 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">Submit a prospect for closing</h1>
            <p className="mt-2 max-w-2xl text-sm text-white/60">
              Send us someone warm. Our closing team contacts them and helps them join, and you keep 100% of the referral credit for 30 days, including toward the Festival
              Promo.
            </p>
          </div>

          {!address ? (
            <div className="rounded-3xl border border-white/10 bg-white/[0.04] p-6 text-center">
              <p className="text-sm text-white/70">Connect your member wallet. You sign once to prove it is you (free, no transaction).</p>
              <button type="button" onClick={() => connect?.()} className="theme-button-primary mt-4 rounded-xl px-6 py-3 text-sm font-bold">
                Connect wallet
              </button>
            </div>
          ) : (
            <>
              <div className="flex gap-2">
                {tabBtn("submit", "Submit a prospect")}
                {tabBtn("mine", "My leads")}
              </div>

              {tab === "submit" ? (
                <div className="rounded-3xl border border-white/10 bg-white/[0.04] p-5 sm:p-7">
                  {outcome && (
                    <p className={`mb-5 rounded-2xl border px-4 py-3 text-sm ${outcome.tone === "ok" ? "border-emerald-400/30 bg-emerald-500/10 text-emerald-100" : "border-amber-400/30 bg-amber-400/10 text-amber-100"}`}>{outcome.text}</p>
                  )}
                  <LeadForm key={formKey} variant="prospect" submitLabel="Sign & send to the closing team" busyLabel="Waiting for your wallet…" onSubmit={submit} />
                </div>
              ) : (
                <div className="rounded-3xl border border-white/10 bg-white/[0.04] p-5 sm:p-7">
                  {!mine ? (
                    <div className="text-center">
                      <p className="text-sm text-white/65">See everyone you brought or submitted, and where they are with the closing team.</p>
                      <button type="button" onClick={() => void loadMine()} disabled={loading} className="theme-button-primary mt-4 rounded-xl px-6 py-3 text-sm font-bold disabled:opacity-60">
                        {loading ? "Waiting for your wallet…" : "Load my leads"}
                      </button>
                      {mineError && <p className="mt-3 text-sm text-rose-300">{mineError}</p>}
                    </div>
                  ) : (
                    <div className="space-y-4">
                      <div className="grid grid-cols-3 gap-2.5">
                        {[
                          ["Leads", mine.leads.length],
                          ["Converted", mine.converted],
                          ["Open", mine.leads.filter((l) => ["new_lead", "contacted", "qualified", "onboarding"].includes(l.status)).length],
                        ].map(([k, n]) => (
                          <div key={k as string} className="rounded-2xl border border-white/10 bg-black/30 px-3 py-2.5">
                            <p className="text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-white/50">{k}</p>
                            <p className="text-2xl font-bold text-white">{n}</p>
                          </div>
                        ))}
                      </div>
                      {mine.leads.length === 0 ? (
                        <p className="text-sm text-white/55">No leads yet. Share your link or submit a prospect.</p>
                      ) : (
                        <ul className="space-y-2">
                          {mine.leads.map((l) => (
                            <li key={l.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl border border-white/10 bg-black/30 px-3.5 py-3 text-sm">
                              <span className="min-w-0 flex-1 font-semibold text-white">{l.name}</span>
                              <span className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${STATUS_TONE[l.status] ?? ""}`}>{statusLabel(l.status)}</span>
                              <span className="w-full text-xs text-white/45 sm:w-auto">
                                {l.phoneMasked} · {l.country} · {l.origin === "member" ? "submitted by you" : l.src ? `via ${l.src}` : "via your link"} · {day(l.createdAt)}
                                {l.highestPackage ? ` · Package ${l.highestPackage}` : ""}
                                {l.status !== "converted" && l.lockedUntil && daysLeft(l.lockedUntil) > 0 ? ` · credit locked ${daysLeft(l.lockedUntil)}d` : ""}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                      <button type="button" onClick={() => setMine(null)} className="text-sm font-semibold text-white/50 underline underline-offset-4 hover:text-white">
                        Refresh
                      </button>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </main>
    </>
  );
}
