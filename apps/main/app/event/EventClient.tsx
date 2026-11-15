"use client";

import Image from "next/image";
import { useEffect, useState, useSyncExternalStore, type FormEvent } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Header } from "../../components/Navigation/AppHeader";
import { AREA_COUNCILS, EVENT } from "../../lib/event";
import { Confetti, FloatingPrizes, GalaCountdown, PrizeRibbon } from "./EventBits";

type Props = { when: { date: string; time: string | null } | null; venue: string | null; startsAt: number };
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

function TicketCard({ ticket, onNew, celebrate }: { ticket: Ticket; onNew: () => void; celebrate: boolean }) {
  const [copied, setCopied] = useState(false);

  const copy = () => {
    void navigator.clipboard?.writeText(ticket.code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const share = () => {
    const text = `I will be at the RicoMatrix Success Gala in Abuja on 4 December! Free for Abuja residents, with an iPhone 18, a vacation abroad, a solar generator and more to be won. Reserve your seat: ${window.location.origin}/event`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
  };

  return (
    <div className="relative">
    {celebrate && !ticket.already && <Confetti />}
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
          Screenshot this page so you have your code on gala day. Keep your phone on, we will send event updates to this number.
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
    </div>
  );
}

const STEPS = [
  { icon: "📝", title: "Reserve", text: "Fill in the short form below. It takes under a minute." },
  { icon: "🎟️", title: "Get your code", text: "You receive a confirmation code. Screenshot it." },
  { icon: "🎉", title: "Come and win", text: "Show your code at the gala, celebrate and go home with prizes." },
];

const FAQ = [
  { q: "Who can attend?", a: "Anyone living in Abuja, in any of the six area councils. You do not need to be a RicoMatrix member." },
  { q: "Is it really free?", a: "Yes. Entry is free. You only need to reserve your seat." },
  { q: "What should I bring?", a: "Your phone with your confirmation code. A screenshot works." },
  { q: "Can my friends come?", a: "Yes, but each person needs their own reservation. Use the invite button on your confirmation to share the link." },
  { q: "Where is the venue?", a: "It is in Abuja. The exact venue and start time are sent to registered guests on the phone number they give." },
];

function Reveal({ children, delay = 0, className = "" }: { children: React.ReactNode; delay?: number; className?: string }) {
  const reduce = useReducedMotion();
  if (reduce) return <div className={className}>{children}</div>;
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 22 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-40px" }}
      transition={{ duration: 0.5, delay, ease: "easeOut" }}
    >
      {children}
    </motion.div>
  );
}

function SectionTitle({ kicker, title, id }: { kicker: string; title: string; id?: string }) {
  return (
    <div className="text-center">
      <p className="text-[0.68rem] font-semibold uppercase tracking-[0.3em] text-yellow-300/80">{kicker}</p>
      <h2 id={id} className="mt-2 font-serif text-3xl font-semibold text-slate-50 sm:text-4xl">{title}</h2>
    </div>
  );
}

export default function EventClient({ when, venue, startsAt }: Props) {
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
  const [celebrate, setCelebrate] = useState(false);
  const [seen, setSeen] = useState({ form: false, hero: true });
  const reduce = useReducedMotion();

  // The floating "Reserve" button on phones shows only when neither the hero buttons nor the form are on screen.
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        const key = entry.target.id === "reserve" ? "form" : "hero";
        setSeen((v) => (v[key] === entry.isIntersecting ? v : { ...v, [key]: entry.isIntersecting }));
      }
    });
    for (const id of ["reserve", "hero-cta"]) {
      const el = document.getElementById(id);
      if (el) io.observe(el);
    }
    return () => io.disconnect();
  }, []);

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
      setCelebrate(true);
      saveTicket({
        code: data.code,
        name: form.name.trim(),
        lga: form.lga,
        phone: form.phone.trim(),
        already: Boolean(data.alreadyRegistered),
      });
      window.scrollTo({ top: (document.getElementById("reserve")?.getBoundingClientRect().top ?? 0) + window.scrollY - 80, behavior: "smooth" });
    } catch {
      setError("Network problem. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  const cta =
    "inline-flex min-h-12 items-center justify-center rounded-[10px] bg-gradient-to-r from-yellow-300 via-amber-400 to-yellow-500 px-7 text-sm font-semibold text-black shadow-[0_10px_30px_-8px_rgba(250,204,21,0.5)] transition hover:brightness-110";

  return (
    <>
      <Header />
      <div className="theme-shell theme-page-shell">
        <div className="theme-container px-4 pb-32 sm:px-6 sm:pb-20 lg:px-8">
          {/* Hero */}
          <section className="relative mx-auto mt-6 max-w-4xl overflow-hidden rounded-[22px] border border-yellow-500/30 bg-gradient-to-b from-slate-900/90 via-slate-950 to-black px-5 py-10 text-center shadow-[0_0_80px_rgba(250,204,21,0.14)] sm:px-12 sm:py-14">
            <motion.div
              className="pointer-events-none absolute inset-x-0 -top-28 h-72 bg-[radial-gradient(circle_at_top,_rgba(250,204,21,0.30),_transparent_70%)]"
              animate={reduce ? undefined : { opacity: [0.7, 1, 0.7] }}
              transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }}
            />
            <FloatingPrizes />
            <div className="relative mx-auto flex h-16 w-16 items-center justify-center overflow-hidden rounded-full border border-yellow-500/40 bg-slate-950">
              <Image src="/logo.png" alt="RicoMatrix" width={40} height={40} className="object-contain" priority />
            </div>
            <p className="relative mt-5 inline-flex items-center gap-2 rounded-full border border-yellow-400/40 bg-yellow-400/10 px-4 py-1.5 text-[0.7rem] font-semibold uppercase tracking-[0.22em] text-yellow-200">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-yellow-300" aria-hidden="true" />
              You are invited · Abuja
            </p>
            <h1 className="relative mt-4 font-serif text-5xl font-semibold leading-[1.05] text-slate-50 sm:text-7xl">
              RicoMatrix Success
              <span className="mt-1 block bg-gradient-to-r from-yellow-200 via-amber-300 to-yellow-500 bg-clip-text text-transparent">Gala 2026</span>
            </h1>
            <p className="relative mx-auto mt-5 max-w-xl text-base leading-relaxed text-slate-300 sm:text-lg">
              We are celebrating the success of our users. Come, celebrate with us, and you could drive home a{" "}
              <span className="font-semibold text-yellow-200">brand new iPhone 18</span>, a{" "}
              <span className="font-semibold text-yellow-200">vacation abroad</span> or a{" "}
              <span className="font-semibold text-yellow-200">solar generator</span>.
            </p>
            <p className="relative mt-6 text-xs font-semibold uppercase tracking-[0.25em] text-yellow-300/80">
              {when ? `${when.date}${when.time ? ` · ${when.time}` : ""}` : "4 December 2026"}
            </p>
            <div className="relative mt-3">
              <GalaCountdown startsAt={startsAt} />
            </div>
            <div id="hero-cta" className="relative mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <a href="#reserve" className={cta}>
                {ticket ? "View my reservation" : "Reserve my seat · it is free"}
              </a>
              <a href="#prizes" className="inline-flex min-h-12 items-center justify-center rounded-[10px] border border-slate-700 bg-slate-900/70 px-6 text-sm font-semibold text-slate-200 transition hover:border-yellow-500/40 hover:text-yellow-100">
                See the prizes
              </a>
            </div>
          </section>

          {/* Ribbon */}
          <div className="-mx-4 mt-6 sm:mx-0 sm:overflow-hidden sm:rounded-[12px]">
            <PrizeRibbon />
          </div>

          {/* Grand prizes */}
          <section id="prizes" className="mx-auto mt-14 max-w-4xl scroll-mt-24" aria-labelledby="grand-title">
            <Reveal>
              <SectionTitle kicker="Grand prizes" title="Big wins on the night" id="grand-title" />
            </Reveal>
            <div className="mt-7 grid gap-4 sm:grid-cols-3">
              {EVENT.grandPrizes.map((p, i) => (
                <Reveal key={p.title} delay={i * 0.1}>
                  <div className="group relative h-full overflow-hidden rounded-[18px] border border-yellow-400/40 bg-gradient-to-b from-yellow-500/[0.14] via-slate-950 to-black p-6 text-center transition duration-300 hover:-translate-y-1 hover:border-yellow-300 hover:shadow-[0_18px_50px_-14px_rgba(250,204,21,0.45)]">
                    <span className="absolute right-3 top-3 rounded-full bg-yellow-300 px-2.5 py-0.5 text-[0.6rem] font-bold uppercase tracking-[0.14em] text-black">Grand prize</span>
                    <div className="mx-auto mt-3 flex h-24 w-24 items-center justify-center rounded-full bg-yellow-400/10 text-6xl ring-1 ring-yellow-400/30 transition duration-300 group-hover:scale-110" aria-hidden="true">
                      {p.icon}
                    </div>
                    <h3 className="mt-4 font-serif text-3xl font-semibold text-slate-50">{p.title}</h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-slate-400">{p.text}</p>
                  </div>
                </Reveal>
              ))}
            </div>

            <Reveal className="mt-4">
              <p className="mb-3 text-center text-sm font-medium text-slate-400">Plus plenty more to take home</p>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {EVENT.morePrizes.map((p) => (
                  <div key={p.title} className="flex flex-col items-center gap-2 rounded-[14px] border border-slate-800 bg-slate-900/50 px-3 py-4 text-center transition hover:border-yellow-500/40">
                    <span className="text-3xl" aria-hidden="true">{p.icon}</span>
                    <span className="text-sm font-semibold text-slate-100">{p.title}</span>
                  </div>
                ))}
              </div>
            </Reveal>
          </section>

          {/* Details */}
          <Reveal className="mx-auto mt-12 grid max-w-4xl gap-3 sm:grid-cols-3">
            <Detail icon="📍" label="Where" value={venue ?? "Abuja, Nigeria"} sub={venue ? "Abuja, Nigeria" : "Venue sent to registered guests"} />
            <Detail icon="📅" label="When" value={when ? when.date : "4 December 2026"} sub={when?.time ?? "Start time sent to registered guests"} />
            <Detail icon="🎟️" label="Entry" value="Free for Abuja residents" sub="Reservation required" />
          </Reveal>

          {/* How it works */}
          <section className="mx-auto mt-14 max-w-4xl" aria-labelledby="how-title">
            <Reveal>
              <SectionTitle kicker="Simple as 1, 2, 3" title="How it works" id="how-title" />
            </Reveal>
            <ol className="mt-7 grid gap-3 sm:grid-cols-3">
              {STEPS.map((st, i) => (
                <Reveal key={st.title} delay={i * 0.1}>
                  <li className="relative h-full list-none rounded-[16px] border border-slate-800 bg-slate-900/50 p-5">
                    <span className="absolute -top-3 left-5 flex h-7 w-7 items-center justify-center rounded-full bg-yellow-300 text-sm font-bold text-black">{i + 1}</span>
                    <p className="mt-1 text-3xl" aria-hidden="true">{st.icon}</p>
                    <h3 className="mt-2 text-lg font-semibold text-slate-50">{st.title}</h3>
                    <p className="mt-1 text-sm leading-relaxed text-slate-400">{st.text}</p>
                  </li>
                </Reveal>
              ))}
            </ol>
          </section>

          {/* Reservation */}
          <section id="reserve" className="mx-auto mt-14 max-w-xl scroll-mt-24" aria-labelledby="reserve-title">
            {ticket ? (
              <TicketCard
                ticket={ticket}
                celebrate={celebrate}
                onNew={() => {
                  saveTicket(null);
                  setCelebrate(false);
                  setForm({ name: "", phone: "", lga: "", website: "" });
                }}
              />
            ) : (
              <form onSubmit={submit} noValidate className="rounded-[18px] border border-yellow-500/30 bg-slate-900/60 p-5 shadow-[0_0_50px_rgba(250,204,21,0.08)] sm:p-7">
                <p className="text-[0.68rem] font-semibold uppercase tracking-[0.3em] text-yellow-300/80">Takes under a minute</p>
                <h2 id="reserve-title" className="mt-1 font-serif text-4xl font-semibold text-slate-50">Reserve your seat</h2>
                <p className="mt-1 text-sm text-slate-400">Fill in your details and get your confirmation code instantly.</p>

                <div className="mt-5 space-y-4">
                  <label className="block">
                    <span className={LABEL}>Full name</span>
                    <input className={FIELD} value={form.name} onChange={set("name")} autoComplete="name" placeholder="e.g. Amina Yusuf" maxLength={80} required />
                  </label>
                  <label className="block">
                    <span className={LABEL}>Phone number</span>
                    <input className={FIELD} value={form.phone} onChange={set("phone")} type="tel" inputMode="tel" autoComplete="tel" placeholder="08012345678" maxLength={20} required />
                    <span className="mt-1.5 block text-xs text-slate-500">We send venue and time updates to this number.</span>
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

                <button type="submit" disabled={busy} className={`${cta} mt-6 w-full text-base disabled:cursor-not-allowed disabled:opacity-60`}>
                  {busy ? "Reserving…" : "Confirm my reservation 🎉"}
                </button>
                <p className="mt-3 text-center text-xs text-slate-500">One reservation per phone number. Your details are only used for this event.</p>
              </form>
            )}
          </section>

          {/* FAQ */}
          <section className="mx-auto mt-14 max-w-2xl" aria-labelledby="faq-title">
            <Reveal>
              <SectionTitle kicker="Good to know" title="Questions" id="faq-title" />
            </Reveal>
            <div className="mt-6 divide-y divide-slate-800 rounded-[14px] border border-slate-800 bg-slate-900/40">
              {FAQ.map((f) => (
                <details key={f.q} className="group px-5 py-4">
                  <summary className="flex min-h-8 cursor-pointer list-none items-center justify-between gap-4 text-base font-semibold text-slate-100 [&::-webkit-details-marker]:hidden">
                    {f.q}
                    <span aria-hidden="true" className="text-xl text-yellow-300 transition group-open:rotate-45">+</span>
                  </summary>
                  <p className="mt-2 text-sm leading-relaxed text-slate-400">{f.a}</p>
                </details>
              ))}
            </div>
          </section>
        </div>
      </div>

      {/* Floating call to action on phones, until the form is on screen */}
      {!ticket && !seen.form && !seen.hero && (
        <a
          href="#reserve"
          className="fixed inset-x-4 bottom-24 z-40 inline-flex min-h-12 items-center justify-center rounded-full bg-gradient-to-r from-yellow-300 via-amber-400 to-yellow-500 px-6 text-sm font-bold text-black shadow-[0_12px_32px_-6px_rgba(250,204,21,0.6)] sm:hidden"
        >
          🎟️ Reserve my seat
        </a>
      )}
    </>
  );
}
