"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useSyncExternalStore } from "react";
import { isAddress } from "viem";
import { LeadForm, type LeadFormValues } from "../../components/Leads/LeadForm";
import { useLeadGate } from "../../components/Leads/LeadGate";
import { captureLeadParams, postJson } from "../../lib/leadsClient";

const subscribeNoop = () => () => {};

export default function JoinClient() {
  const router = useRouter();
  const gate = useLeadGate();
  // The link's ?ref= and ?src= live in the browser, so the form only appears once the page is on the client.
  const mounted = useSyncExternalStore(subscribeNoop, () => true, () => false);
  const params = useMemo(() => (mounted ? captureLeadParams() : { ref: "", src: "" }), [mounted]);
  const [done, setDone] = useState<{ duplicate: boolean; kept: boolean } | null>(null);

  const submit = async (values: LeadFormValues) => {
    const res = await postJson<{ duplicate: boolean; referrerKept: boolean }>("/api/leads", { ...values, src: params.src });
    if (!res.ok) return { error: res.error, field: res.field };
    await gate.refreshMe();
    setDone({ duplicate: res.data.duplicate, kept: res.data.referrerKept });
  };

  const goOn = () => router.push(params.ref && isAddress(params.ref) ? `/?ref=${params.ref}` : "/");

  return (
    <main className="theme-shell flex min-h-screen items-start justify-center px-4 py-8 sm:items-center sm:py-12">
      <div className="w-full max-w-lg">
        <Link href="/" className="mb-6 flex justify-center" aria-label="RicoMatrix home">
          <Image src="/card/logo-wordmark.png" alt="RicoMatrix" width={150} height={68} priority />
        </Link>

        <div className="rounded-3xl border border-amber-300/25 bg-[linear-gradient(160deg,#1a160e,#0b0d12_55%)] p-5 shadow-[0_30px_90px_-20px_rgba(0,0,0,0.9)] sm:p-8">
          {done ? (
            <div className="space-y-4 text-center">
              <p className="text-5xl" aria-hidden="true">
                ✅
              </p>
              <h1 className="text-2xl font-bold tracking-tight text-white">{done.duplicate ? "Welcome back" : "You're in"}</h1>
              <p className="text-sm text-white/65">
                {done.duplicate ? "We already had your details, so nothing was duplicated." : "Our team may reach out on WhatsApp to help you get started."}
                {done.kept && " Your original referrer keeps the credit."}
              </p>
              <button type="button" onClick={goOn} className="theme-button-primary w-full rounded-xl px-5 py-3 text-sm font-bold">
                Continue and connect my wallet →
              </button>
            </div>
          ) : (
            <>
              <p className="text-[0.68rem] font-bold uppercase tracking-[0.22em] text-amber-300">Step 1 of 2</p>
              <h1 className="mt-1 text-2xl font-bold tracking-tight text-white sm:text-3xl">Join RicoMatrix</h1>
              <p className="mb-5 mt-1 text-sm text-white/60">A quick profile first. One minute, no username, no password. You connect your wallet next.</p>
              {mounted ? (
                <LeadForm
                  variant="gate"
                  linkedRef={params.ref || undefined}
                  submitLabel="Save and continue →"
                  onSubmit={submit}
                  footer={<p className="text-center text-xs text-white/40">Your details are used only by the RicoMatrix team to help you get started.</p>}
                />
              ) : (
                <div className="h-64" aria-hidden="true" />
              )}
            </>
          )}
        </div>
      </div>
    </main>
  );
}
