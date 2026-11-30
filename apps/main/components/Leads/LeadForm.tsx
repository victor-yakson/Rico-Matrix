"use client";

import { useMemo, useState, type ChangeEvent, type FormEvent, type ReactNode } from "react";
import { AGE_BRACKETS, COUNTRY_DIAL, HEARD_FROM, NG_STATES, countryOptions } from "../../lib/leadData";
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

const INPUT =
  "w-full rounded-xl border border-white/15 bg-black/40 px-3.5 py-2.5 text-sm text-white outline-none transition placeholder:text-white/35 focus:border-amber-300 focus:ring-2 focus:ring-amber-300/20";
const LABEL = "mb-1 block text-xs font-semibold text-white/70";

function Field({ label, error, hint, children }: { label: string; error?: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <div>
      <label className={LABEL}>{label}</label>
      {children}
      {error ? <p className="mt-1 text-xs text-rose-300">{error}</p> : hint ? <p className="mt-1 text-xs text-white/45">{hint}</p> : null}
    </div>
  );
}

const guessCountry = () => {
  try {
    const region = new Intl.Locale(navigator.language).region;
    if (region && region in COUNTRY_DIAL) return region;
  } catch {
    // fall through
  }
  return "NG"; // most of the audience
};

/**
 * One form for all three jobs. It checks everything in the browser first (so mistakes show next to the field), then
 * hands clean, normalised values to `onSubmit`, which does the saving and any wallet signing.
 */
export function LeadForm({ variant, linkedRef, submitLabel, busyLabel = "Saving…", onSubmit, footer }: Props) {
  const countries = useMemo(() => countryOptions(), []);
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

  const set = (k: keyof typeof v) => (e: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const value = e.target.type === "checkbox" ? (e.target as HTMLInputElement).checked : e.target.value;
    setV((s) => ({ ...s, [k]: value }));
    setErrors((s) => ({ ...s, [k === "state" || k === "city" ? "stateCity" : k]: undefined, form: undefined }));
  };

  const isNg = v.country === "NG";
  const dial = COUNTRY_DIAL[v.country];
  const stateCity = isNg ? [v.state, v.city.trim()].filter(Boolean).join(", ") : v.state;
  const phonePreview = v.phone.trim() ? normalizeIntlPhone(v.phone, v.country) : null;
  const wantsHeard = variant !== "prospect";

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const parsed = parseLeadFields({ ...v, stateCity }, { requireHeard: variant === "gate" });
    if (!parsed.ok) {
      setErrors({ [parsed.field]: parsed.error });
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
      if (out?.error) setErrors({ [(out.field as LeadFieldName) || "form"]: out.error });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-3.5">
      {/* honeypot: hidden from people, irresistible to bots */}
      <input type="text" name="website" tabIndex={-1} autoComplete="off" value={v.website} onChange={set("website")} className="absolute left-[-9999px] h-0 w-0 opacity-0" aria-hidden="true" />

      <Field label={variant === "prospect" ? "Prospect's full name" : "Full name"} error={errors.fullName}>
        <input className={INPUT} value={v.fullName} onChange={set("fullName")} placeholder="First and last name" autoComplete={variant === "prospect" ? "off" : "name"} maxLength={80} />
      </Field>

      <div className="grid gap-3.5 sm:grid-cols-2">
        <Field label="Country" error={errors.country}>
          <select className={INPUT} value={v.country} onChange={(e) => { set("country")(e); setV((s) => ({ ...s, state: "", city: "" })); }} autoComplete={variant === "prospect" ? "off" : "country"}>
            {countries.map((c) => (
              <option key={c.code} value={c.code} className="bg-slate-900">
                {c.name} (+{c.dial})
              </option>
            ))}
          </select>
        </Field>

        {isNg ? (
          <Field label="State" error={errors.stateCity}>
            <select className={INPUT} value={v.state} onChange={set("state")}>
              <option value="" className="bg-slate-900">
                Choose a state
              </option>
              {NG_STATES.map((s) => (
                <option key={s} value={s} className="bg-slate-900">
                  {s}
                </option>
              ))}
            </select>
          </Field>
        ) : (
          <Field label="State / city" error={errors.stateCity}>
            <input className={INPUT} value={v.state} onChange={set("state")} placeholder="e.g. Accra" maxLength={120} autoComplete={variant === "prospect" ? "off" : "address-level1"} />
          </Field>
        )}
      </div>

      {isNg && (
        <Field label="City or area (optional)">
          <input className={INPUT} value={v.city} onChange={set("city")} placeholder="e.g. Ikeja" maxLength={60} />
        </Field>
      )}

      <Field
        label={variant === "prospect" ? "Prospect's WhatsApp number" : "Active WhatsApp number"}
        error={errors.phone}
        hint={phonePreview ? (phonePreview.ok ? <span className="text-emerald-300">Saved as {phonePreview.value}</span> : undefined) : dial ? `Start with 0 or +${dial}, or type the full international number.` : undefined}
      >
        <div className="flex items-stretch gap-2">
          <span className="flex items-center rounded-xl border border-white/15 bg-white/5 px-3 text-sm font-semibold text-white/70">+{dial}</span>
          <input className={INPUT} value={v.phone} onChange={set("phone")} placeholder={isNg ? "0801 234 5678" : "Phone number"} inputMode="tel" autoComplete={variant === "prospect" ? "off" : "tel"} maxLength={24} />
        </div>
      </Field>

      <Field label="Email address" error={errors.email}>
        <input className={INPUT} type="email" value={v.email} onChange={set("email")} placeholder="you@example.com" inputMode="email" autoComplete={variant === "prospect" ? "off" : "email"} maxLength={254} />
      </Field>

      <div className="grid gap-3.5 sm:grid-cols-2">
        <Field label="Age bracket" error={errors.ageBracket}>
          <select className={INPUT} value={v.ageBracket} onChange={set("ageBracket")}>
            <option value="" className="bg-slate-900">
              Choose
            </option>
            {AGE_BRACKETS.map((a) => (
              <option key={a} value={a} className="bg-slate-900">
                {a}
              </option>
            ))}
          </select>
        </Field>

        {wantsHeard && (
          <Field label="How did you hear about us?" error={errors.heardFrom}>
            <select className={INPUT} value={v.heardFrom} onChange={set("heardFrom")}>
              <option value="" className="bg-slate-900">
                {variant === "gate" ? "Choose" : "Choose (optional)"}
              </option>
              {HEARD_FROM.map((h) => (
                <option key={h.key} value={h.key} className="bg-slate-900">
                  {h.label}
                </option>
              ))}
            </select>
          </Field>
        )}
      </div>

      {variant === "gate" && (
        <Field
          label="Who referred you? (code)"
          error={errors.ref}
          hint={linkedRef ? "Taken from your invitation link." : "Their license number or wallet address. Leave blank if nobody did."}
        >
          <input className={`${INPUT} ${linkedRef ? "cursor-not-allowed opacity-70" : ""}`} value={v.ref} onChange={set("ref")} readOnly={Boolean(linkedRef)} placeholder="e.g. 20 or 0x…" maxLength={42} autoComplete="off" />
        </Field>
      )}

      {variant === "prospect" && (
        <>
          <Field label="How do you know them?" error={errors.howTheyKnow}>
            <input className={INPUT} value={v.howTheyKnow} onChange={set("howTheyKnow")} placeholder="e.g. Friend, colleague, church" maxLength={200} />
          </Field>
          <Field label="Notes for the closing team (optional)" error={errors.notes}>
            <textarea className={`${INPUT} min-h-[5rem] resize-y`} value={v.notes} onChange={set("notes")} placeholder="Anything that helps: interests, best time to call, budget…" maxLength={1000} />
          </Field>
        </>
      )}

      <div>
        <label className="flex cursor-pointer items-start gap-2.5 text-xs leading-relaxed text-white/70">
          <input type="checkbox" checked={v.consent} onChange={set("consent")} className="mt-0.5 h-4 w-4 shrink-0 accent-amber-400" />
          <span>
            {variant === "prospect"
              ? "I confirm this person agreed to be contacted by the RicoMatrix team on WhatsApp, phone or email."
              : "I agree that RicoMatrix may contact me on WhatsApp, phone and email about my registration, and keep these details for that purpose."}
          </span>
        </label>
        {errors.consent && <p className="mt-1 text-xs text-rose-300">{errors.consent}</p>}
      </div>

      {errors.form && <p className="rounded-xl border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-200">{errors.form}</p>}

      <button type="submit" disabled={busy} className="theme-button-primary w-full rounded-xl px-5 py-3 text-sm font-bold disabled:opacity-60">
        {busy ? busyLabel : submitLabel}
      </button>
      {footer}
    </form>
  );
}
