"use client";

import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { useSignMessage } from "wagmi";
import { useConnectModal } from "@rainbow-me/rainbowkit";
import { CONTACT_ACTION_DELETE, CONTACT_ACTION_SAVE, contactMessage, parseContact, type ContactInput } from "../../lib/festivalContact";

type Props = {
  address?: string;
  /** Whether this wallet already has details on file (null while unknown). */
  saved: boolean | null;
  /** Called after details are saved or removed, so the status refreshes. */
  onChanged: () => void;
};

const messageOf = (e: unknown) => {
  const err = e as { shortMessage?: string; message?: string };
  return (err.shortMessage ?? err.message ?? "Something went wrong").split("\n")[0];
};

/**
 * Winners' contact details. The wallet signs a message that shows exactly what is being saved, so details can only be
 * saved or removed by the wallet they belong to. Nothing is read back out: the page only learns "on file" or not.
 */
export function ContactCard({ address, saved, onChanged }: Props) {
  const { signMessageAsync } = useSignMessage();
  const { openConnectModal } = useConnectModal();
  const [form, setForm] = useState<ContactInput>({ name: "", phone: "", email: "" });
  const [busy, setBusy] = useState<"save" | "delete" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [masked, setMasked] = useState<ContactInput | null>(null);

  const set = (k: keyof ContactInput) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setForm((f) => ({ ...f, [k]: e.target.value }));
    setError(null);
  };

  const call = async (method: "POST" | "DELETE", body: Record<string, unknown>) => {
    const res = await fetch("/api/festival/contact", { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const json = (await res.json()) as { ok: boolean; error?: string; masked?: ContactInput };
    if (!res.ok || !json.ok) throw new Error(json.error ?? "The request failed.");
    return json;
  };

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!address) return openConnectModal?.();
    const parsed = parseContact(form);
    if (!parsed.ok) return setError(parsed.error);
    setBusy("save");
    setError(null);
    try {
      const issuedAt = Date.now();
      const signature = await signMessageAsync({ message: contactMessage(CONTACT_ACTION_SAVE, address, issuedAt, parsed.value) });
      const json = await call("POST", { wallet: address, ...parsed.value, issuedAt, signature });
      setMasked(json.masked ?? null);
      setForm({ name: "", phone: "", email: "" });
      toast.success("Details saved", { description: "We will use them only to reach you about prizes." });
      onChanged();
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(null);
    }
  };

  const remove = async () => {
    if (!address) return;
    setBusy("delete");
    setError(null);
    try {
      const issuedAt = Date.now();
      const signature = await signMessageAsync({ message: contactMessage(CONTACT_ACTION_DELETE, address, issuedAt) });
      await call("DELETE", { wallet: address, issuedAt, signature });
      setMasked(null);
      toast.success("Details removed");
      onChanged();
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(null);
    }
  };

  return (
    <section id="contact" aria-labelledby="contact-title" className="fx-glass fx-reveal scroll-mt-24 p-5 sm:p-7">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="contact-title" className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
          Winner details
        </h2>
        {saved && <span className="fx-pill border-emerald-400/40 text-emerald-200">✓ On file</span>}
      </div>
      <p className="mt-2 text-sm text-white/60">So we can reach you about prizes, even the ones we ship. Used for nothing else.</p>

      {!address ? (
        <button type="button" onClick={() => openConnectModal?.()} className="fx-btn fx-btn-primary mt-5">
          Connect wallet <span aria-hidden="true">→</span>
        </button>
      ) : (
        <form onSubmit={save} className="mt-5 grid gap-3 sm:grid-cols-3" noValidate>
          <input className="fx-input" value={form.name} onChange={set("name")} placeholder="Full name" autoComplete="name" aria-label="Full name" maxLength={80} />
          <input className="fx-input" value={form.phone} onChange={set("phone")} placeholder="Phone, e.g. 0801 234 5678" autoComplete="tel" inputMode="tel" aria-label="Phone number" maxLength={24} />
          <input className="fx-input" value={form.email} onChange={set("email")} placeholder="Email" autoComplete="email" inputMode="email" type="email" aria-label="Email address" maxLength={254} />
          <div className="flex flex-wrap items-center gap-3 sm:col-span-3">
            <button type="submit" disabled={busy !== null} className="fx-btn fx-btn-primary disabled:opacity-50">
              {busy === "save" ? "Waiting for your wallet…" : saved ? "Update details" : "Save details"}
            </button>
            {saved && (
              <button type="button" onClick={() => void remove()} disabled={busy !== null} className="text-sm font-semibold text-white/60 underline underline-offset-4 hover:text-white disabled:opacity-50">
                {busy === "delete" ? "Removing…" : "Remove my details"}
              </button>
            )}
            <span className="text-xs text-white/40">Your wallet asks for one free signature. No transaction.</span>
          </div>
        </form>
      )}

      {masked && (
        <p className="mt-4 text-sm text-emerald-200">
          Saved: {masked.name} · {masked.phone} · {masked.email}
        </p>
      )}
      {error && <p className="mt-3 rounded-2xl border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-200">{error}</p>}
    </section>
  );
}
