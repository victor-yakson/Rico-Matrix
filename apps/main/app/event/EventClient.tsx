"use client";

import Image from "next/image";
import { useState, useSyncExternalStore, type FormEvent } from "react";
import { Header } from "../../components/Navigation/AppHeader";
import { AREA_COUNCILS, EVENT } from "../../lib/event";

type Props = { when: { date: string; time: string | null } | null; venue: string | null };
type Ticket = { code: string; name: string; lga: string; phone: string; already: boolean };

const STORAGE_KEY = "rico-gala-ticket";

const FIELD =
  "mt-1.5 block w-full min-h-12 rounded-[10px] border border-slate-700 bg-slate-900/80 px-4 text-base text-slate-50 placeholder:text-slate-500 focus:border-yellow-400/70 focus:outline-none focus:ring-2 focus:ring-yellow-400/20";
const LABEL = "block text-xs font-semibold uppercase tracking-[0.14em] text-slate-400";

// The saved ticket lives in localStorage; a tiny store keeps the page in sync without an effect and
// gives the server and the first client render the same (empty) answer.
const listeners = new Set<() => void>();
const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => void listeners.delete(cb);
};
const notify = () => listeners.forEach((cb) => cb());

function readRaw(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

let memoryTicket: string | null = null; // used when localStorage is unavailable
const snapshot = () => readRaw() ?? memoryTicket;

function saveTicket(t: Ticket | null) {
  memoryTicket = t ? JSON.stringify(t) : null;
  try {
    if (t) localStorage.setItem(STORAGE_KEY, memoryTicket as string);
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    // private mode: the in-memory copy still shows the confirmation
  }
  notify();
}

function Detail({ icon, label, value, sub }: { icon: string; label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-[12px] border border-slate-800 bg-slate-900/50 p-4">
      <p className="text-2xl" aria-hidden="true">{icon}</p>
      <p className="mt-2 text-[0.65rem] font-semibold uppercase tracking-[0.18em] text-yellow-300/80">{label}</p>
      <p className="mt-1 text-base font-semibold leading-snug text-slate-50">{value}</p>
      {sub && <p className="mt-0.5 text-sm text-slate-400">{sub}</p>}
    </div>
  );
}

function TicketCard({ ticket, onNew }: { ticket: Ticket; onNew: () => void }) {
  const [copied, setCopied] = useState(false);

  const copy = () => {
    void navigator.clipboard?.writeText(ticket.code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const share = () => {
    const text = `I will be at the RicoMatrix Success Gala in Abuja on 4 December! Free for Abuja residents, with rice, ACs and cooking oil to be won. Reserve your seat: ${window.location.origin}/event`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
  };

  return (
    <div className="overflow-hidden rounded-[16px] border border-yellow-500/40 bg-gradient-to-b from-slate-900 to-black shadow-[0_0_50px_rgba(250,204,21,0.12)]">
      <div className="border-b border-dashed border-yellow-500/30 bg-yellow-400/[0.07] px-5 py-5 text-center">
        <p className="text-3xl" aria-hidden="true">🎉</p>
        <h2 className="mt-2 font-serif text-3xl font-semibold text-slate-50">
          {ticket.already ? "You are already registered" : "Your seat is reserved"}
        </h2>
        <p className="mt-1 text-sm text-slate-400">Show this confirmation code at the entrance.</p>
      </div>
      <div className="space-y-4 px-5 py-5">
        <button
          type="button"
          onClick={copy}
          className="block w-full rounded-[12px] border border-yellow-500/40 bg-black/60 px-4 py-4 text-center transition hover:border-yellow-300"
          aria-label="Copy confirmation code"
        >
          <span className="block text-[0.65rem] font-semibold uppercase tracking-[0.2em] text-yellow-300/80">Confirmation code</span>
          <span className="mt-1 block font-mono text-3xl font-bold tracking-widest text-yellow-200">{ticket.code}</span>
          <span className="mt-1 block text-xs text-slate-500">{copied ? "Copied" : "Tap to copy"}</span>
        </button>

        {!ticket.already && (
          <dl className="divide-y divide-slate-800 rounded-[12px] border border-slate-800 bg-slate-900/40 text-sm">
            {[
              ["Name", ticket.name],
              ["Phone", ticket.phone],
              ["Area council", ticket.lga],
            ].map(([k, v]) => (
              <div key={k} className="flex items-baseline justify-between gap-4 px-4 py-2.5">
                <dt className="text-slate-400">{k}</dt>
                <dd className="text-right font-medium text-slate-100">{v}</dd>
              </div>
            ))}
          </dl>
        )}

        <p className="text-center text-sm text-slate-400">
          Take a screenshot of this page so you have your code on the day. Keep your phone on, we will use your number for event updates.
        </p>

        <div className="flex flex-col gap-2.5 sm:flex-row">
          <button
            type="button"
            onClick={share}
            className="inline-flex min-h-12 flex-1 items-center justify-center rounded-[10px] bg-gradient-to-r from-yellow-300 via-amber-400 to-yellow-500 px-5 text-sm font-semibold text-black transition hover:brightness-110"
          >
            Invite a friend on WhatsApp
          </button>
          <button
            type="button"
            onClick={onNew}
            className="inline-flex min-h-12 flex-1 items-center justify-center rounded-[10px] border border-slate-700 bg-slate-900/70 px-5 text-sm font-semibold text-slate-200 transition hover:border-yellow-500/40"
          >
            Register someone else
          </button>
        </div>
      </div>
    </div>
  );
}

export default function EventClient({ when, venue }: Props) {
  const raw = useSyncExternalStore(subscribe, snapshot, () => null);
  const ticket = ((): Ticket | null => {
    try {
      return raw ? (JSON.parse(raw) as Ticket) : null;
    } catch {
      return null;
    }
  })();
  const [form, setForm] = useState({ name: "", phone: "", lga: "", website: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setError("");
    setBusy(true);
    try {
      const res = await fetch("/api/event/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = (await res.json().catch(() => null)) as { ok?: boolean; error?: string; code?: string; alreadyRegistered?: boolean } | null;
      if (!res.ok || !data?.ok || !data.code) {
        setError(data?.error || "Something went wrong. Please try again.");
        return;
      }
      const t: Ticket = {
        code: data.code,
        name: form.name.trim(),
        lga: form.lga.trim(),
        phone: form.phone.trim(),
        already: Boolean(data.alreadyRegistered),
      };
      saveTicket(t);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch {
      setError("Network problem. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Header />
      <div className="theme-shell theme-page-shell">
        <div className="theme-container px-4 pb-32 sm:px-6 sm:pb-16 lg:px-8">
          {/* Hero */}
          <section className="relative mx-auto mt-6 max-w-3xl overflow-hidden rounded-[20px] border border-yellow-500/25 bg-gradient-to-b from-slate-900/90 via-slate-950 to-black px-5 py-10 text-center shadow-[0_0_60px_rgba(250,204,21,0.10)] sm:px-10 sm:py-14">
            <div className="pointer-events-none absolute inset-x-0 -top-24 h-56 bg-[radial-gradient(circle_at_top,_rgba(250,204,21,0.24),_transparent_70%)]" />
            <div className="relative mx-auto flex h-16 w-16 items-center justify-center overflow-hidden rounded-full border border-yellow-500/40 bg-slate-950">
              <Image src="/logo.png" alt="RicoMatrix" width={40} height={40} className="object-contain" priority />
            </div>
            <p className="relative mt-5 text-[0.7rem] font-semibold uppercase tracking-[0.35em] text-yellow-300/80">You are invited</p>
            <h1 className="relative mt-3 font-serif text-4xl font-semibold leading-tight text-slate-50 sm:text-6xl">{EVENT.name}</h1>
            <p className="relative mt-1 font-serif text-2xl text-yellow-200 sm:text-3xl">Abuja</p>
            <p className="relative mx-auto mt-5 max-w-xl text-base leading-relaxed text-slate-300">
              We are celebrating the success of our users, and the gala is open to everyone living in Abuja. Come and celebrate with us, and go home with rice, an air conditioner or cooking oil.
            </p>
            <a
              href="#reserve"
              className="relative mt-7 inline-flex min-h-12 items-center justify-center rounded-[10px] bg-gradient-to-r from-yellow-300 via-amber-400 to-yellow-500 px-7 text-sm font-semibold text-black transition hover:brightness-110"
            >
              Reserve my seat
            </a>
          </section>

          {/* Details */}
          <section className="mx-auto mt-6 grid max-w-3xl gap-3 sm:grid-cols-3" aria-label="Event details">
            <Detail icon="📍" label="Where" value={venue ?? "Abuja, Nigeria"} sub={venue ? "Abuja, Nigeria" : "Venue shared with registered guests"} />
            <Detail icon="📅" label="When" value={when ? when.date : "4 December 2026"} sub={when ? (when.time ?? "Start time shared with registered guests") : "Start time shared with registered guests"} />
            <Detail icon="🎟️" label="Entry" value="Free for Abuja residents" sub="Reservation required" />
          </section>

          {/* Giveaways */}
          <section className="mx-auto mt-10 max-w-3xl" aria-labelledby="giveaways">
            <h2 id="giveaways" className="text-center font-serif text-3xl font-semibold text-slate-50">Giveaways on the night</h2>
            <div className="mt-5 grid gap-3 sm:grid-cols-3">
              {EVENT.giveaways.map((g) => (
                <div key={g.title} className="rounded-[14px] border border-yellow-500/20 bg-gradient-to-b from-yellow-500/[0.07] to-transparent p-5 text-center">
                  <p className="text-4xl" aria-hidden="true">{g.icon}</p>
                  <h3 className="mt-3 text-lg font-semibold text-slate-50">{g.title}</h3>
                  <p className="mt-1 text-sm text-slate-400">{g.text}</p>
                </div>
              ))}
            </div>
          </section>

          {/* Reservation */}
          <section id="reserve" className="mx-auto mt-10 max-w-xl scroll-mt-24" aria-labelledby="reserve-title">
            {ticket ? (
              <TicketCard
                ticket={ticket}
                onNew={() => {
                  saveTicket(null);
                  setForm({ name: "", phone: "", lga: "", website: "" });
                }}
              />
            ) : (
              <form onSubmit={submit} noValidate className="rounded-[16px] border border-slate-800 bg-slate-900/50 p-5 sm:p-7">
                <h2 id="reserve-title" className="font-serif text-3xl font-semibold text-slate-50">Reserve your seat</h2>
                <p className="mt-1 text-sm text-slate-400">Fill in your details to get a confirmation code.</p>

                <div className="mt-5 space-y-4">
                  <label className="block">
                    <span className={LABEL}>Full name</span>
                    <input className={FIELD} value={form.name} onChange={set("name")} autoComplete="name" placeholder="e.g. Amina Yusuf" maxLength={80} required />
                  </label>
                  <label className="block">
                    <span className={LABEL}>Phone number</span>
                    <input className={FIELD} value={form.phone} onChange={set("phone")} type="tel" inputMode="tel" autoComplete="tel" placeholder="08012345678" maxLength={20} required />
                  </label>
                  <label className="block">
                    <span className={LABEL}>Area council</span>
                    <select className={FIELD} value={form.lga} onChange={set("lga")} required>
                      <option value="">Select your area council</option>
                      {AREA_COUNCILS.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                    <span className="mt-1.5 block text-xs text-slate-500">This gala is only for people living in Abuja (FCT).</span>
                  </label>

                  {/* Honeypot: hidden from people, tempting to bots. */}
                  <div className="absolute -left-[9999px] h-0 w-0 overflow-hidden" aria-hidden="true">
                    <label>
                      Website
                      <input tabIndex={-1} autoComplete="off" value={form.website} onChange={set("website")} />
                    </label>
                  </div>
                </div>

                {error && (
                  <p role="alert" className="mt-4 rounded-[10px] border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={busy}
                  className="mt-6 inline-flex min-h-12 w-full items-center justify-center rounded-[10px] bg-gradient-to-r from-yellow-300 via-amber-400 to-yellow-500 px-6 text-base font-semibold text-black transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {busy ? "Reserving…" : "Confirm my reservation"}
                </button>
                <p className="mt-3 text-center text-xs text-slate-500">One reservation per phone number. Your details are only used for this event.</p>
              </form>
            )}
          </section>
        </div>
      </div>
    </>
  );
}
