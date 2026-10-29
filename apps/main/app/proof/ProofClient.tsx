"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import { useReducedMotion } from "framer-motion";
import { Header } from "../../components/Navigation/AppHeader";
import {
  AccountDetails,
  summarize,
  type ProofResult,
  type RegisteredAccount,
} from "../../components/Lookup/AccountDetails";

type Chip = { label: string; ask: string };
type Msg =
  | { id: number; role: "user"; text: string }
  | { id: number; role: "assistant"; pending: true }
  | { id: number; role: "assistant"; pending?: false; text: string; account?: RegisteredAccount; chips?: Chip[]; error?: boolean; instant?: boolean };

const fmt = (n: number) => n.toLocaleString("en-US");

// Pulls the intent out of a free-text question. The assistant only answers about licenses, so this is
// deliberately small: a number is a license id, plus a couple of keywords.
function interpret(text: string, total: number | null): { id: number } | { reply: string } {
  const t = text.trim();
  const num = /#?\b(\d{1,9})\b/.exec(t);
  if (num && Number(num[1]) > 0) return { id: Number(num[1]) };
  if (/\b(latest|newest|last|recent)\b/i.test(t) && total) return { id: total };
  if (/\b(random|anyone|surprise)\b/i.test(t) && total) return { id: 1 + Math.floor(Math.random() * total) };
  if (/\b(first|oldest)\b/i.test(t)) return { id: 1 };
  return {
    reply:
      "I look up RicoMatrix licenses by their ID. Try “Show license #1234”, or just send a number. " +
      (total ? `Valid IDs run from 1 to ${fmt(total)}.` : ""),
  };
}

// Reveals text a few characters at a time, like a streamed answer.
function Typed({ text, instant, onDone }: { text: string; instant?: boolean; onDone: () => void }) {
  const reduce = useReducedMotion();
  const skip = instant || reduce;
  const [n, setN] = useState(skip ? text.length : 0);

  useEffect(() => {
    if (n >= text.length) {
      onDone();
      return;
    }
    const t = setTimeout(() => setN((v) => Math.min(text.length, v + 3)), 16);
    return () => clearTimeout(t);
  }, [n, text, onDone]);

  return <span className="whitespace-pre-wrap">{text.slice(0, n)}</span>;
}

function Avatar() {
  return (
    <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full border border-yellow-500/30 bg-slate-950">
      <Image src="/logo.png" alt="" width={20} height={20} className="object-contain" />
    </div>
  );
}

function AssistantMessage({ m, onAsk, onSettled }: { m: Extract<Msg, { role: "assistant" }>; onAsk: (q: string) => void; onSettled: () => void }) {
  const [typed, setTyped] = useState(false);
  const [copied, setCopied] = useState(false);
  const settled = useRef(false);
  const handleDone = useCallback(() => {
    setTyped(true);
    if (!settled.current) {
      settled.current = true;
      onSettled();
    }
  }, [onSettled]);

  if (m.pending) {
    return (
      <div className="flex gap-3">
        <Avatar />
        <div className="flex items-center gap-1.5 rounded-2xl rounded-tl-sm border border-slate-800 bg-slate-900/60 px-4 py-3.5" aria-label="Reading BNB Smart Chain">
          {[0, 150, 300].map((d) => (
            <span key={d} className="h-2 w-2 animate-bounce rounded-full bg-yellow-300/80" style={{ animationDelay: `${d}ms` }} />
          ))}
          <span className="ml-2 text-xs text-slate-500">Reading BNB Smart Chain…</span>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-w-0 gap-3">
      <Avatar />
      <div className="min-w-0 flex-1">
        <div
          className={`rounded-2xl rounded-tl-sm border px-4 py-3.5 text-sm leading-relaxed ${
            m.error ? "border-red-500/30 bg-red-500/10 text-red-200" : "border-slate-800 bg-slate-900/60 text-slate-200"
          }`}
        >
          <Typed text={m.text} instant={m.instant} onDone={handleDone} />
          {typed && m.account && (
            <>
              <AccountDetails r={m.account} onAsk={(id) => onAsk(`Show license #${id}`)} />
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard?.writeText(`${window.location.origin}/proof?id=${m.account!.licenseId}`);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1500);
                }}
                className="mt-4 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-200 hover:border-yellow-500/40"
              >
                {copied ? "Link copied" : "Copy share link"}
              </button>
            </>
          )}
        </div>
        {typed && m.chips && m.chips.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2">
            {m.chips.map((c) => (
              <button
                key={c.label}
                type="button"
                onClick={() => onAsk(c.ask)}
                className="rounded-full border border-yellow-500/25 bg-yellow-500/[0.06] px-3.5 py-1.5 text-xs font-medium text-yellow-100 transition hover:border-yellow-400/60 hover:bg-yellow-500/10"
              >
                {c.label}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function ProofChat() {
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [total, setTotal] = useState<number | null>(null);
  const totalRef = useRef<number | null>(null);
  const nextId = useRef(1);
  const bottom = useRef<HTMLDivElement>(null);
  const started = useRef(false);

  const scrollDown = useCallback(() => {
    requestAnimationFrame(() => bottom.current?.scrollIntoView({ behavior: "smooth", block: "end" }));
  }, []);

  const setTotalCount = (n: number | null) => {
    if (n === null) return;
    totalRef.current = n;
    setTotal(n);
  };

  const ask = useCallback(
    async (raw: string) => {
      const text = raw.trim();
      if (!text || busy) return;
      setBusy(true);
      setInput("");
      const userId = nextId.current++;
      const replyId = nextId.current++;
      setMessages((m) => [...m, { id: userId, role: "user", text }, { id: replyId, role: "assistant", pending: true }]);
      scrollDown();

      const finish = (reply: Msg) => {
        setMessages((m) => m.map((x) => (x.id === replyId ? reply : x)));
        setBusy(false);
      };

      const intent = interpret(text, totalRef.current);
      if ("reply" in intent) {
        finish({
          id: replyId,
          role: "assistant",
          text: intent.reply,
          chips: [{ label: "Show license #1", ask: "Show license #1" }, ...(totalRef.current ? [{ label: "Newest member", ask: "Show the newest license" }] : [])],
        });
        return;
      }

      try {
        const res = await fetch(`/api/proof?id=${intent.id}`);
        const data = (await res.json()) as ProofResult;
        if (!data.ok) {
          finish({ id: replyId, role: "assistant", error: true, text: data.error, chips: [{ label: "Try again", ask: text }] });
        } else if (!data.registered) {
          setTotalCount(data.totalLicenses);
          const t = data.totalLicenses ?? totalRef.current;
          finish({
            id: replyId,
            role: "assistant",
            text: `There's no license #${fmt(data.licenseId)} yet.${t ? ` ${fmt(t)} users are registered, so valid IDs run from 1 to ${fmt(t)}.` : ""}`,
            chips: t ? [{ label: `Show #${fmt(t)}`, ask: `Show license #${t}` }] : [],
          });
        } else {
          setTotalCount(data.totalLicenses);
          window.history.replaceState(null, "", `/proof?id=${data.licenseId}`);
          document.title = `Royalty Holder #${data.licenseId} | RicoMatrix`;
          const chips: Chip[] = [];
          if (data.referrerId > 0) chips.push({ label: `Referrer #${data.referrerId}`, ask: `Show license #${data.referrerId}` });
          if (data.referrals[0]) chips.push({ label: `First referral #${data.referrals[0].licenseId}`, ask: `Show license #${data.referrals[0].licenseId}` });
          if (data.licenseId < data.totalLicenses) chips.push({ label: `Next #${data.licenseId + 1}`, ask: `Show license #${data.licenseId + 1}` });
          finish({ id: replyId, role: "assistant", text: summarize(data), account: data, chips });
        }
      } catch {
        finish({ id: replyId, role: "assistant", error: true, text: "Network error. Please try again.", chips: [{ label: "Try again", ask: text }] });
      }
    },
    [busy, scrollDown],
  );

  // First load: read the user count, greet, and answer a shared ?id= link right away.
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const sharedId = new URLSearchParams(window.location.search).get("id");
    void fetch("/api/proof/stats")
      .then((r) => r.json())
      .then((d: { ok: boolean; totalLicenses?: number }) => d.ok && setTotalCount(d.totalLicenses ?? null))
      .catch(() => undefined)
      .finally(() => {
        if (sharedId) void ask(`Show license #${sharedId}`);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="mx-auto flex max-w-4xl flex-col pb-4">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3 border-b border-slate-800/80 pb-5">
        <div>
          <p className="theme-kicker mb-2">RicoMatrix • Proof</p>
          <h1 className="theme-title text-3xl md:text-4xl">Ask the proof</h1>
          <p className="theme-copy mt-1 text-sm">Ask about any license. Answers are read live from BNB Smart Chain.</p>
        </div>
        <div className="flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/[0.07] px-4 py-2" aria-live="polite">
          <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
          <span className="text-sm font-semibold tabular-nums text-emerald-200">{total === null ? "…" : fmt(total)}</span>
          <span className="text-xs text-emerald-100/70">users registered</span>
        </div>
      </div>

      <div className="space-y-5" role="log" aria-live="polite">
        <div className="flex gap-3">
          <Avatar />
          <div className="max-w-xl rounded-2xl rounded-tl-sm border border-slate-800 bg-slate-900/60 px-4 py-3.5 text-sm leading-relaxed text-slate-200">
            Hi, I can show the packages, earnings, royalty, RICO and referrals of any RicoMatrix license.{" "}
            {total ? (
              <>
                There are currently <span className="font-semibold text-yellow-200">{fmt(total)} users</span>, so valid IDs run from 1 to {fmt(total)}.
              </>
            ) : null}{" "}
            Send an ID to begin.
            <div className="mt-3 flex flex-wrap gap-2">
              {[
                { label: "Show license #1", ask: "Show license #1" },
                ...(total ? [{ label: "Newest member", ask: "Show the newest license" }, { label: "Random account", ask: "Show a random license" }] : []),
              ].map((c) => (
                <button
                  key={c.label}
                  type="button"
                  disabled={busy}
                  onClick={() => void ask(c.ask)}
                  className="rounded-full border border-yellow-500/25 bg-yellow-500/[0.06] px-3.5 py-1.5 text-xs font-medium text-yellow-100 transition hover:border-yellow-400/60 hover:bg-yellow-500/10 disabled:opacity-50"
                >
                  {c.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {messages.map((m) =>
          m.role === "user" ? (
            <div key={m.id} className="flex justify-end">
              <p className="max-w-[85%] rounded-2xl rounded-tr-sm bg-gradient-to-r from-yellow-300 via-amber-400 to-yellow-500 px-4 py-2.5 text-sm font-medium text-black">
                {m.text}
              </p>
            </div>
          ) : (
            <AssistantMessage key={m.id} m={m} onAsk={(q) => void ask(q)} onSettled={scrollDown} />
          ),
        )}
        <div ref={bottom} />
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void ask(input);
        }}
        className="sticky bottom-[4.75rem] z-20 mt-8 lg:bottom-4"
      >
        <div className="flex items-center gap-2 rounded-2xl border border-slate-700 bg-slate-950/95 p-2 shadow-[0_18px_44px_rgba(0,0,0,0.5)] backdrop-blur-xl transition focus-within:border-yellow-400/60 focus-within:shadow-[0_0_0_3px_rgba(241,210,133,0.16),0_18px_44px_rgba(0,0,0,0.5)]">
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about a license, e.g. “Show license #1234”"
            spellCheck={false}
            autoComplete="off"
            aria-label="Ask about a license"
            className="min-w-0 flex-1 bg-transparent px-3 py-2.5 text-sm text-slate-100 rounded-xl outline-none focus:shadow-none! focus-visible:shadow-none! placeholder:text-slate-500"
          />
          <button
            type="submit"
            disabled={busy || !input.trim()}
            aria-label="Send"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-r from-yellow-300 via-amber-400 to-yellow-500 text-black transition hover:brightness-110 disabled:opacity-40"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" className="h-5 w-5" aria-hidden="true">
              <path d="M12 19V5m0 0-6 6m6-6 6 6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </div>
        <p className="mt-2 text-center text-[0.68rem] text-slate-500">Public on-chain data only. Not financial advice.</p>
      </form>
    </div>
  );
}

export default function ProofClient() {
  return (
    <>
      <Header />
      <div className="theme-shell theme-page-shell">
        <div className="theme-container px-4 sm:px-6 lg:px-8">
          <ProofChat />
        </div>
      </div>
    </>
  );
}
