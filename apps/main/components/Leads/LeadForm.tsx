"use client";

import { useEffect, useId, useMemo, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import { AGE_BRACKETS, CALLING_CODES, COUNTRY_DIAL, HEARD_FROM, NG_STATES, countryOptions } from "../../lib/leadData";
import { normalizeIntlPhone, parseLeadFields, type LeadFieldName, type LeadFields } from "../../lib/leads";

export type LeadFormValues = LeadFields & { ref: string; consent: true; /** Honeypot: always blank for a real person. */ website: string };
export type LeadFormResult = { error?: string; field?: string } | void;

type Props = {
  /** gate = public form before connecting, profile = existing wallet owner, prospect = a member recommending someone. */
  variant: "gate" | "profile" | "prospect";
  /** A referral code that came with the link. It is shown read-only; the field is only editable when this is blank. */
  linkedRef?: string;
  submitLabel: string;
  busyLabel?: string;
  onSubmit: (values: LeadFormValues) => Promise<LeadFormResult>;
  /** Shown under the form (for example "no wallet needed yet"). */
  footer?: ReactNode;
};

// ---------------------------------------------------------------- building blocks

const flag = (cc: string) => (cc.length === 2 ? String.fromCodePoint(...[...cc.toUpperCase()].map((c) => 127397 + c.charCodeAt(0))) : "🌍");

/** Countries most of our audience is in, shown first. */
const POPULAR = ["NG", "GH", "KE", "ZA", "GB", "US", "CA", "AE"];

const SHELL =
  "group relative block rounded-xl border border-white/10 bg-white/[0.04] px-3.5 pb-1.5 pt-1.5 transition focus-within:border-amber-300/70 focus-within:bg-white/[0.07] focus-within:ring-[3px] focus-within:ring-amber-300/10 hover:border-white/20";
const SHELL_ERR = "!border-rose-400/70 !ring-[3px] !ring-rose-400/10";
const CAPTION = "block text-[0.62rem] font-semibold uppercase tracking-[0.1em] text-white/45 transition group-focus-within:text-amber-200/90";
const CONTROL = "block w-full bg-transparent text-[1rem] leading-6 text-white !outline-none !shadow-none placeholder:text-white/25";

function Shell({ label, error, hint, children, ok, as = "label" }: { label: string; error?: string; hint?: ReactNode; children: ReactNode; ok?: boolean; as?: "label" | "div" }) {
  const Tag = as;
  return (
    <div>
      <Tag className={`${SHELL} ${error ? SHELL_ERR : ""}`}>
        <span className={CAPTION}>{label}</span>
        {children}
        {ok && !error && (
          <svg viewBox="0 0 20 20" className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-emerald-400" fill="none" stroke="currentColor" strokeWidth="2.2" aria-label="Looks good">
            <path d="M4 10.5l4 4 8-9" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}
      </Tag>
      {error ? <p className="mt-1.5 px-1 text-xs text-rose-300">{error}</p> : hint ? <p className="mt-1.5 px-1 text-xs text-white/45">{hint}</p> : null}
    </div>
  );
}

type Option = { value: string; label: string; lead?: string; tail?: string; keywords?: string };

/**
 * A searchable picker that opens in the page flow (no floating layer, so it never gets clipped inside the sign-up
 * sheet). Type to filter, arrow keys + Enter to choose, Escape to close.
 */
function Picker({
  label,
  value,
  onChange,
  options,
  pinned = [],
  placeholder,
  searchPlaceholder,
  error,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: Option[];
  pinned?: string[];
  placeholder: string;
  searchPlaceholder: string;
  error?: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const listId = useId();

  const selected = options.find((o) => o.value === value);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q) return options.filter((o) => `${o.label} ${o.tail ?? ""} ${o.value} ${o.keywords ?? ""}`.toLowerCase().includes(q));
    const top = pinned.map((p) => options.find((o) => o.value === p)).filter((o): o is Option => Boolean(o));
    return pinned.length ? [...top, ...options.filter((o) => !pinned.includes(o.value))] : options;
  }, [options, pinned, query]);

  useEffect(() => {
    if (!open) return;
    // Bring the field to the top so the whole list is visible. On phones the search box is not focused automatically,
    // because the on-screen keyboard would cover the list; people tap it only if they want to type.
    root.current?.scrollIntoView({ block: "start", behavior: "smooth" });
    if (!window.matchMedia("(pointer: coarse)").matches) search.current?.focus();
    const away = (e: PointerEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);

  useEffect(() => {
    if (open) root.current?.querySelector<HTMLElement>(`[data-i="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active, open]);

  const choose = (v: string) => {
    onChange(v);
    setOpen(false);
    setQuery("");
  };
  const toggle = () => {
    setOpen((o) => !o);
    setQuery("");
    setActive(Math.max(0, rows.findIndex((r) => r.value === value)));
  };
  const key = (e: KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => Math.min(rows.length - 1, a + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(0, a - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (rows[active]) choose(rows[active].value);
    } else if (e.key === "Escape") {
      e.preventDefault();
      setOpen(false);
    }
  };

  return (
    <div ref={root} className="scroll-mt-24">
      <button type="button" onClick={toggle} aria-haspopup="listbox" aria-expanded={open} aria-controls={listId} className={`${SHELL} ${open ? "!border-amber-300/70 !bg-white/[0.07]" : ""} ${error ? SHELL_ERR : ""} w-full text-left`}>
        <span className={CAPTION}>{label}</span>
        <span className="flex items-center gap-2.5 text-[1rem] leading-6">
          {selected ? (
            <>
              {selected.lead && <span className="text-lg leading-none">{selected.lead}</span>}
              <span className="min-w-0 flex-1 truncate text-white">{selected.label}</span>
              {selected.tail && <span className="text-sm text-white/45">{selected.tail}</span>}
            </>
          ) : (
            <span className="flex-1 text-white/30">{placeholder}</span>
          )}
          <svg viewBox="0 0 20 20" className={`h-4 w-4 shrink-0 text-white/50 transition ${open ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
            <path d="M5 8l5 5 5-5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
      </button>

      {open && (
        <div className="mt-2 overflow-hidden rounded-2xl border border-white/10 bg-[#0d0f12]/95 shadow-[0_18px_50px_-12px_rgba(0,0,0,0.8)] backdrop-blur-xl">
          <div className="flex items-center gap-2 border-b border-white/10 px-3.5 py-2.5">
            <svg viewBox="0 0 20 20" className="h-4 w-4 shrink-0 text-white/40" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
              <circle cx="9" cy="9" r="5.5" />
              <path d="M13.5 13.5L17 17" strokeLinecap="round" />
            </svg>
            <input
              ref={search}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setActive(0);
              }}
              onKeyDown={key}
              placeholder={searchPlaceholder}
              aria-label={searchPlaceholder}
              autoComplete="off"
              className="w-full bg-transparent text-[1rem] text-white !outline-none !shadow-none placeholder:text-white/30"
            />
          </div>
          <ul id={listId} role="listbox" className="max-h-60 overflow-y-auto overscroll-contain p-1.5">
            {rows.map((o, i) => {
              const showHeading = !query && pinned.length > 0 && (i === 0 || i === pinned.length);
              return (
                <li key={o.value} role="presentation">
                  {showHeading && <p className="px-3 pb-1 pt-2 text-[0.65rem] font-semibold uppercase tracking-[0.14em] text-white/35">{i === 0 ? "Popular" : "All"}</p>}
                  <button
                    type="button"
                    role="option"
                    aria-selected={o.value === value}
                    data-i={i}
                    onClick={() => choose(o.value)}
                    onMouseMove={() => setActive(i)}
                    className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-[0.95rem] transition ${i === active ? "bg-white/10" : ""} ${o.value === value ? "text-amber-200" : "text-white/90"}`}
                  >
                    {o.lead && <span className="w-6 text-center text-xl leading-none">{o.lead}</span>}
                    <span className="min-w-0 flex-1 truncate">{o.label}</span>
                    {o.tail && <span className="text-sm tabular-nums text-white/40">{o.tail}</span>}
                    {o.value === value && (
                      <svg viewBox="0 0 20 20" className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                        <path d="M4 10.5l4 4 8-9" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    )}
                  </button>
                </li>
              );
            })}
            {rows.length === 0 && <li className="px-3 py-6 text-center text-sm text-white/40">Nothing matches “{query}”.</li>}
          </ul>
        </div>
      )}
    </div>
  );
}

/** Tap-to-choose pills for short lists (age bracket, how you heard). */
function Chips({ label, value, onChange, options, error, hint }: { label: string; value: string; onChange: (v: string) => void; options: { value: string; label: string }[]; error?: string; hint?: string }) {
  return (
    <div>
      <p className="mb-1.5 px-0.5 text-[0.62rem] font-semibold uppercase tracking-[0.12em] text-white/45">{label}</p>
      <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-1.5">
        {options.map((o) => {
          const on = o.value === value;
          return (
            <button
              key={o.value}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => onChange(o.value)}
              className={`rounded-full border px-3.5 py-1.5 text-sm font-medium transition active:scale-95 ${
                on ? "border-amber-300 bg-amber-300 text-black shadow-[0_6px_20px_-6px_rgba(252,211,77,0.6)]" : "border-white/12 bg-white/[0.04] text-white/80 hover:border-white/30 hover:bg-white/[0.08]"
              }`}
            >
              {o.label}
            </button>
          );
        })}
      </div>
      {error ? <p className="mt-1.5 px-1 text-xs text-rose-300">{error}</p> : hint ? <p className="mt-1.5 px-1 text-xs text-white/45">{hint}</p> : null}
    </div>
  );
}

// ---------------------------------------------------------------- smart input helpers

/** "ada okafor" / "ADA OKAFOR" → "Ada Okafor". Mixed-case names (McDonald, de Souza) are left exactly as typed. */
const tidyName = (raw: string) => {
  const t = raw.replace(/\s+/g, " ").trim();
  return t === t.toLowerCase() || t === t.toUpperCase() ? t.toLowerCase().replace(/(^|[\s\-'])(\p{L})/gu, (_, a: string, b: string) => a + b.toUpperCase()) : t;
};

const groupDigits = (d: string, nigerian: boolean) => {
  if (nigerian && d.startsWith("0")) return [d.slice(0, 4), d.slice(4, 7), d.slice(7, 11)].filter(Boolean).join(" ");
  return [d.slice(0, 3), d.slice(3, 6), d.slice(6, 10), d.slice(10, 15)].filter(Boolean).join(" ");
};

/** The country whose calling code a pasted "+…" number starts with (longest code first, popular countries preferred). */
const countryForDialled = (digits: string, current: string): { country: string; rest: string } | null => {
  for (const len of [3, 2, 1]) {
    const code = digits.slice(0, len);
    if (!CALLING_CODES.has(code)) continue;
    const rest = digits.slice(len);
    if (COUNTRY_DIAL[current] === code) return { country: current, rest };
    const match = POPULAR.find((c) => COUNTRY_DIAL[c] === code) ?? Object.keys(COUNTRY_DIAL).find((c) => COUNTRY_DIAL[c] === code);
    if (match) return { country: match, rest };
  }
  return null;
};

/**
 * What people paste into the referral box: a wallet address, a license number, or the whole invite link
 * ("https://…/?ref=0x…"). Anything recognisable is reduced to the address or number; the rest is left as typed.
 */
const cleanRef = (raw: string) => {
  const t = raw.trim();
  const fromLink = /[?&]ref=(0x[0-9a-fA-F]{40}|#?\d{1,9})(?![0-9a-zA-Z])/.exec(t);
  if (fromLink) return fromLink[1];
  const address = /0x[0-9a-fA-F]{40}(?![0-9a-fA-F])/.exec(t);
  if (address) return address[0];
  return t.replace(/\s/g, "");
};
const shortRef = (r: string) => (/^0x[0-9a-fA-F]{40}$/.test(r) ? `${r.slice(0, 6)}…${r.slice(-4)}` : r.startsWith("#") ? r : `#${r}`);

const EMAIL_DOMAINS = ["gmail.com", "yahoo.com", "outlook.com", "hotmail.com", "icloud.com"];
const EMAIL_TYPOS: Record<string, string> = {
  "gmial.com": "gmail.com",
  "gmai.com": "gmail.com",
  "gamil.com": "gmail.com",
  "gmail.con": "gmail.com",
  "gmail.co": "gmail.com",
  "gmal.com": "gmail.com",
  "yaho.com": "yahoo.com",
  "yahooo.com": "yahoo.com",
  "yahoo.con": "yahoo.com",
  "hotmial.com": "hotmail.com",
  "hotmail.con": "hotmail.com",
  "outlook.con": "outlook.com",
};

/** Domains worth offering for what has been typed after the "@", and a corrected address for known typos. */
const emailHelp = (email: string): { domains: string[]; fix: string | null } => {
  const at = email.indexOf("@");
  if (at < 1) return { domains: [], fix: null };
  const local = email.slice(0, at);
  const domain = email.slice(at + 1).toLowerCase();
  if (EMAIL_TYPOS[domain]) return { domains: [], fix: `${local}@${EMAIL_TYPOS[domain]}` };
  if (EMAIL_DOMAINS.includes(domain) || domain.includes(".")) return { domains: [], fix: null };
  return { domains: EMAIL_DOMAINS.filter((d) => d.startsWith(domain)).slice(0, 3), fix: null };
};

const guessCountry = () => {
  // Nigeria is where most of the audience is. Only another country we recognise from the browser's region overrides it
  // when that region is one of the popular ones; otherwise people in transit would land on an unfamiliar default.
  try {
    const region = new Intl.Locale(navigator.language).region;
    if (region && region !== "US" && POPULAR.includes(region) && region in COUNTRY_DIAL) return region;
  } catch {
    // fall through
  }
  return "NG";
};


// The steps, in the same order the fields are validated, so "the first field that fails" always points at the earliest
// step that needs attention.
const STEPS = ["About you", "Contact", "Finish"] as const;
const STEP_OF: Partial<Record<LeadFieldName | "form", number>> = {
  fullName: 0,
  country: 0,
  stateCity: 0,
  phone: 1,
  email: 1,
  ageBracket: 2,
  heardFrom: 2,
  howTheyKnow: 2,
  notes: 2,
  ref: 2,
  consent: 2,
  form: 2,
};

function Progress({ step }: { step: number }) {
  return (
    <div className="mb-1" role="progressbar" aria-valuemin={1} aria-valuemax={STEPS.length} aria-valuenow={step + 1} aria-label={`Step ${step + 1} of ${STEPS.length}: ${STEPS[step]}`}>
      <div className="flex gap-1.5">
        {STEPS.map((name, i) => (
          <span key={name} className={`h-1.5 flex-1 rounded-full transition-all duration-500 ${i < step ? "bg-amber-300/70" : i === step ? "bg-amber-300" : "bg-white/10"}`} />
        ))}
      </div>
      <p className="mt-2 flex items-baseline justify-between px-0.5 text-xs">
        <span className="font-semibold text-white/85">{STEPS[step]}</span>
        <span className="tabular-nums text-white/40">
          {step + 1} / {STEPS.length}
        </span>
      </p>
    </div>
  );
}

/**
 * One form for all three jobs, shown as three short steps so each screen fits a phone without scrolling. Every step is
 * checked in the browser before moving on (mistakes show next to the field), and the last step hands clean, normalised
 * values to `onSubmit`, which does the saving and any wallet signing.
 */
export function LeadForm({ variant, linkedRef, submitLabel, busyLabel = "Saving…", onSubmit, footer }: Props) {
  const countries = useMemo(() => countryOptions(), []);
  const countryChoices = useMemo<Option[]>(() => countries.map((c) => ({ value: c.code, label: c.name, lead: flag(c.code), tail: `+${c.dial}`, keywords: c.dial })), [countries]);
  const stateChoices = useMemo<Option[]>(() => NG_STATES.map((s) => ({ value: s, label: s })), []);

  const [v, setV] = useState(() => ({
    fullName: "",
    country: typeof navigator === "undefined" ? "NG" : guessCountry(),
    state: "",
    city: "",
    phone: "",
    email: "",
    ageBracket: "",
    heardFrom: "",
    ref: linkedRef ?? "",
    howTheyKnow: "",
    notes: "",
    consent: false,
    website: "", // honeypot
  }));
  const [errors, setErrors] = useState<Partial<Record<LeadFieldName | "form", string>>>({});
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState(0);
  const [editRef, setEditRef] = useState(false); // the visitor chose to replace the referrer that came with the link
  const top = useRef<HTMLDivElement>(null);
  const moved = useRef(false);

  // Each step starts at the top of the form (not on the first render).
  useEffect(() => {
    if (!moved.current) {
      moved.current = true;
      return;
    }
    top.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  }, [step]);

  const upd = <K extends keyof typeof v>(k: K, value: (typeof v)[K]) => {
    setV((s) => ({ ...s, [k]: value }));
    setErrors((s) => ({ ...s, [k === "state" || k === "city" ? "stateCity" : k]: undefined, form: undefined }));
  };

  const isNg = v.country === "NG";
  const dial = COUNTRY_DIAL[v.country];
  const stateCity = isNg ? [v.state, v.city.trim()].filter(Boolean).join(", ") : v.state;
  const phonePreview = v.phone.trim() ? normalizeIntlPhone(v.phone, v.country) : null;
  const nameOk = v.fullName.trim().split(" ").filter((w) => w.length > 1).length >= 2;
  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.email);
  const help = emailHelp(v.email);
  const wantsHeard = variant !== "prospect";
  const off = variant === "prospect" ? "off" : undefined;
  const last = step === STEPS.length - 1;

  /**
   * Formats the number as it is typed. A number pasted with its country code ("+44 7700…", "0044…", "+234803…") switches
   * the country to match and keeps only the national part, so people never fight the country picker.
   */
  const onPhone = (raw: string) => {
    const intl = /^\s*(\+|00)/.test(raw);
    const digits = raw.replace(/\D/g, "").replace(/^00/, "");
    if (intl) {
      const hit = countryForDialled(digits, v.country);
      if (hit) {
        setV((s) => ({ ...s, country: hit.country, state: hit.country === s.country ? s.state : "", city: hit.country === s.country ? s.city : "", phone: groupDigits(hit.rest.replace(/^0+/, ""), false) }));
        setErrors((s) => ({ ...s, phone: undefined, form: undefined }));
        return;
      }
      upd("phone", `+${digits}`); // still typing the code: keep the "+" until it is recognised
      return;
    }
    upd("phone", groupDigits(digits, v.country === "NG"));
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const parsed = parseLeadFields({ ...v, stateCity }, { requireHeard: variant === "gate" });

    if (!last) {
      // Moving on: only complain about fields on this step or an earlier one.
      if (!parsed.ok && (STEP_OF[parsed.field] ?? 2) <= step) {
        const at = STEP_OF[parsed.field] ?? step;
        setErrors({ [parsed.field]: parsed.error });
        setStep(at);
        return;
      }
      setErrors({});
      setStep(step + 1);
      return;
    }

    if (!parsed.ok) {
      setErrors({ [parsed.field]: parsed.error });
      setStep(STEP_OF[parsed.field] ?? step);
      return;
    }
    if (!v.consent) {
      setErrors({ consent: variant === "prospect" ? "Please confirm you have this person's permission." : "Please tick the box to continue." });
      return;
    }
    setBusy(true);
    setErrors({});
    try {
      const out = await onSubmit({ ...parsed.value, ref: v.ref.trim(), consent: true, website: v.website });
      if (out?.error) {
        const field = (out.field as LeadFieldName) || "form";
        setErrors({ [field]: out.error });
        setStep(STEP_OF[field] ?? STEPS.length - 1); // jump to the step that holds the problem field
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-3">
      {/* honeypot: hidden from people, irresistible to bots */}
      <input type="text" name="website" tabIndex={-1} autoComplete="off" value={v.website} onChange={(e) => upd("website", e.target.value)} className="absolute left-[-9999px] h-0 w-0 opacity-0" aria-hidden="true" />

      <div ref={top} className="scroll-mt-4">
        <Progress step={step} />
      </div>

      {step === 0 && (
        <div className="space-y-3">
          <Shell label={variant === "prospect" ? "Prospect's full name" : "Full name"} error={errors.fullName} ok={nameOk}>
            <input className={CONTROL} value={v.fullName} onChange={(e) => upd("fullName", e.target.value)} onBlur={() => v.fullName && upd("fullName", tidyName(v.fullName))} placeholder="First and last name" autoComplete={off ?? "name"} autoCapitalize="words" enterKeyHint="next" maxLength={80} />
          </Shell>

          <Picker
            label="Country"
            value={v.country}
            onChange={(c) => {
              upd("country", c);
              setV((s) => ({ ...s, state: "", city: "" }));
            }}
            options={countryChoices}
            pinned={POPULAR}
            placeholder="Choose your country"
            searchPlaceholder="Search country or code"
            error={errors.country}
          />

          {isNg ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <Picker label="State" value={v.state} onChange={(s) => upd("state", s)} options={stateChoices} placeholder="Choose a state" searchPlaceholder="Search state" error={errors.stateCity} />
              <Shell label="City or area (optional)">
                <input className={CONTROL} value={v.city} onChange={(e) => upd("city", e.target.value)} placeholder="e.g. Ikeja" autoCapitalize="words" enterKeyHint="next" maxLength={60} autoComplete={off ?? "address-level2"} />
              </Shell>
            </div>
          ) : (
            <Shell label="State / city" error={errors.stateCity}>
              <input className={CONTROL} value={v.state} onChange={(e) => upd("state", e.target.value)} placeholder="e.g. Accra" autoCapitalize="words" enterKeyHint="next" maxLength={120} autoComplete={off ?? "address-level1"} />
            </Shell>
          )}
        </div>
      )}

      {step === 1 && (
        <div className="space-y-3">
          <Shell
            label={variant === "prospect" ? "Prospect's WhatsApp number" : "Active WhatsApp number"}
            error={errors.phone}
            ok={Boolean(phonePreview?.ok)}
            hint={phonePreview?.ok ? <span className="text-emerald-300">Saved as {phonePreview.value}</span> : undefined}
          >
            <span className="flex items-center gap-2.5">
              <span className="flex shrink-0 items-center gap-1.5 rounded-md bg-white/[0.08] px-1.5 py-0.5 text-sm font-semibold text-white/80">
                <span className="text-base leading-none">{flag(v.country)}</span>+{dial}
              </span>
              <input className={`${CONTROL} pr-6`} value={v.phone} onChange={(e) => onPhone(e.target.value)} placeholder={isNg ? "0801 234 5678" : "Phone number"} inputMode="tel" enterKeyHint="next" autoComplete={off ?? "tel"} maxLength={26} />
            </span>
          </Shell>

          <Shell label="Email address" error={errors.email} ok={emailOk}>
            <input className={`${CONTROL} pr-6`} type="email" value={v.email} onChange={(e) => upd("email", e.target.value.replace(/\s/g, ""))} onBlur={() => v.email && upd("email", v.email.trim().toLowerCase())} placeholder="you@example.com" inputMode="email" autoCapitalize="none" autoCorrect="off" enterKeyHint="next" autoComplete={off ?? "email"} maxLength={254} />
          </Shell>
          {(help.fix || help.domains.length > 0) && (
            <div className="-mt-1 flex flex-wrap items-center gap-1.5 px-0.5">
              {help.fix ? (
                <button type="button" onClick={() => upd("email", help.fix as string)} className="rounded-full border border-amber-300/40 bg-amber-300/10 px-3 py-1 text-xs text-amber-100">
                  Did you mean <b>{help.fix}</b>?
                </button>
              ) : (
                help.domains.map((d) => (
                  <button key={d} type="button" onClick={() => upd("email", `${v.email.slice(0, v.email.indexOf("@") + 1)}${d}`)} className="rounded-full border border-white/12 bg-white/[0.05] px-3 py-1 text-xs text-white/80 active:scale-95">
                    @{d}
                  </button>
                ))
              )}
            </div>
          )}
        </div>
      )}

      {step === 2 && (
        <div className="space-y-3">
          <Chips label="Age bracket" value={v.ageBracket} onChange={(a) => upd("ageBracket", a)} options={AGE_BRACKETS.map((a) => ({ value: a, label: a }))} error={errors.ageBracket} />

          {wantsHeard && (
            <Chips
              label={variant === "gate" ? "How did you hear about us?" : "How did you hear about us? (optional)"}
              value={v.heardFrom}
              onChange={(h) => upd("heardFrom", h)}
              options={HEARD_FROM.map((h) => ({ value: h.key, label: h.label }))}
              error={errors.heardFrom}
            />
          )}

          {variant === "gate" &&
            (linkedRef && !editRef ? (
              <div className="flex items-center gap-3 rounded-xl border border-emerald-400/25 bg-emerald-400/[0.06] px-3.5 py-2.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-400/15 text-emerald-300">
                  <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                    <path d="M4 10.5l4 4 8-9" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[0.62rem] font-semibold uppercase tracking-[0.1em] text-white/45">Referred by</span>
                  <span className="block truncate font-mono text-[0.95rem] text-white">{shortRef(linkedRef)}</span>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setEditRef(true);
                    upd("ref", "");
                  }}
                  className="shrink-0 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-white/60 underline underline-offset-4 hover:text-white"
                >
                  Change
                </button>
              </div>
            ) : (
              <Shell
                label="Who referred you? (optional)"
                error={errors.ref}
                ok={/^0x[0-9a-fA-F]{40}$/.test(v.ref) || /^#?\d{1,9}$/.test(v.ref)}
                hint="Paste their invite link, wallet address or license number. Leave blank if nobody did."
              >
                <input
                  className={`${CONTROL} pr-6`}
                  value={v.ref}
                  onChange={(e) => upd("ref", cleanRef(e.target.value))}
                  placeholder="Wallet address, license no. or link"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  maxLength={200}
                  autoComplete="off"
                />
              </Shell>
            ))}

          {variant === "prospect" && (
            <>
              <Shell label="How do you know them?" error={errors.howTheyKnow}>
                <input className={CONTROL} value={v.howTheyKnow} onChange={(e) => upd("howTheyKnow", e.target.value)} placeholder="e.g. Friend, colleague, church" maxLength={200} />
              </Shell>
              <Shell label="Notes for the closing team (optional)" error={errors.notes}>
                <textarea className={`${CONTROL} min-h-[5rem] resize-y`} value={v.notes} onChange={(e) => upd("notes", e.target.value)} placeholder="Interests, best time to call, budget…" maxLength={1000} />
              </Shell>
            </>
          )}

          <div>
            <label className={`flex cursor-pointer items-start gap-3 rounded-xl border px-3.5 py-3 text-[0.78rem] leading-relaxed transition ${v.consent ? "border-amber-300/40 bg-amber-300/[0.06] text-white/85" : "border-white/10 bg-white/[0.03] text-white/65"} ${errors.consent ? "!border-rose-400/70" : ""}`}>
              <input type="checkbox" checked={v.consent} onChange={(e) => upd("consent", e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-amber-400" />
              <span>
                {variant === "prospect"
                  ? "I confirm this person agreed to be contacted by the RicoMatrix team on WhatsApp, phone or email."
                  : "I agree that RicoMatrix may contact me on WhatsApp, phone and email about my registration, and keep these details for that purpose."}
              </span>
            </label>
            {errors.consent && <p className="mt-1.5 px-1 text-xs text-rose-300">{errors.consent}</p>}
          </div>
        </div>
      )}

      {errors.form && <p className="rounded-2xl border border-rose-400/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">{errors.form}</p>}

      {/* Stays at the bottom of the screen while the step scrolls, so the main button is always under the thumb. */}
      <div className="sticky bottom-0 z-10 -mx-1 flex gap-2.5 bg-gradient-to-t from-[#0a0b0d] via-[#0a0b0d]/90 to-transparent px-1 pb-[max(0.25rem,env(safe-area-inset-bottom))] pt-4">
        {step > 0 && (
          <button
            type="button"
            onClick={() => {
              setErrors({});
              setStep(step - 1);
            }}
            aria-label="Back"
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/[0.05] text-white/80 transition hover:bg-white/10 active:scale-95"
          >
            <svg viewBox="0 0 20 20" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
              <path d="M12 4l-6 6 6 6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        )}
        <button type="submit" disabled={busy} className="theme-button-primary h-12 min-w-0 flex-1 rounded-xl px-5 text-[0.95rem] font-bold transition active:scale-[0.99] disabled:opacity-60">
          {busy ? busyLabel : last ? submitLabel : "Continue →"}
        </button>
      </div>
      {footer}
    </form>
  );
}
