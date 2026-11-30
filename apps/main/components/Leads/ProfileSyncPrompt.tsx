"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { toast } from "sonner";
import { useAccount, useSignMessage } from "wagmi";
import { LEAD_ACTIONS, leadMessage, signableFields } from "../../lib/leads";
import { postJson, walletErrorMessage, captureLeadParams } from "../../lib/leadsClient";
import { useNow } from "../Festival/format";
import { useLeadGate } from "./LeadGate";
import { LeadForm, type LeadFormValues } from "./LeadForm";

// "Verify & Unlock": a connected wallet that has no profile on file is asked, once, to add it. It never blocks the
// contract and can be put off for a day. A new visitor who already filled in the quick profile only has to sign once to
// link their wallet to it.

const SNOOZE_MS = 24 * 60 * 60 * 1000;
const snoozeKey = (wallet: string) => `rico_profile_snooze_${wallet.toLowerCase()}`;

const snoozedUntil = (wallet: string) => {
  try {
    return Number(window.localStorage.getItem(snoozeKey(wallet))) || 0;
  } catch {
    return 0;
  }
};

// The snooze lives in this browser's storage; a tiny store lets the prompt react to it without an effect.
const listeners = new Set<() => void>();
const subscribe = (cb: () => void) => {
  listeners.add(cb);
  window.addEventListener("storage", cb);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", cb);
  };
};

export function ProfileSyncPrompt() {
  const { address } = useAccount();
  const { signMessageAsync } = useSignMessage();
  const pathname = usePathname();
  const gate = useLeadGate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Hidden on the server and until the clock is known, so nothing flashes before the saved choice is read.
  const until = useSyncExternalStore(subscribe, () => (address ? snoozedUntil(address) : 0), () => Number.MAX_SAFE_INTEGER);
  const now = useNow();
  const snoozed = now === 0 || now < until;

  const { profile, profileOpen, closeProfile, refreshProfile, refreshMe } = gate;
  const quiet = pathname === "/join"; // the page that is itself the form
  const forced = profileOpen;
  const show = Boolean(address) && profile.linked === false && !quiet && (forced || !snoozed);

  const later = useCallback(() => {
    if (address) {
      try {
        window.localStorage.setItem(snoozeKey(address), String(Date.now() + SNOOZE_MS));
      } catch {
        // ignore
      }
    }
    listeners.forEach((cb) => cb());
    closeProfile();
  }, [address, closeProfile]);

  useEffect(() => {
    if (!show) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [show]);

  if (!show || !address) return null;

  const finish = async (message: string) => {
    toast.success(message);
    await Promise.all([refreshProfile(), refreshMe()]);
    closeProfile();
  };

  const linkExisting = async () => {
    setBusy(true);
    setError(null);
    try {
      const issuedAt = Date.now();
      const leadId = gate.me?.leadId;
      if (!leadId) throw new Error("We could not find your quick profile. Fill in your details below instead.");
      const signature = await signMessageAsync({ message: await leadMessage(LEAD_ACTIONS.link, address, issuedAt, { leadId }) });
      const res = await postJson("/api/leads/link", { wallet: address, issuedAt, signature });
      if (!res.ok) throw new Error(res.error);
      await finish("Wallet linked to your profile.");
    } catch (e) {
      setError(walletErrorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const saveProfile = async (values: LeadFormValues) => {
    try {
      const issuedAt = Date.now();
      const { ref, consent, website, ...fields } = values;
      void ref;
      void website;
      const signature = await signMessageAsync({ message: await leadMessage(LEAD_ACTIONS.profile, address, issuedAt, signableFields(fields)) });
      const res = await postJson("/api/leads/profile", { ...fields, consent, wallet: address, issuedAt, signature, src: captureLeadParams().src });
      if (!res.ok) return { error: res.error, field: res.field };
      await finish("Profile saved. Thank you!");
    } catch (e) {
      return { error: walletErrorMessage(e) };
    }
  };

  return (
    <div className="fixed inset-0 z-[900] flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-labelledby="profile-title">
      <div className="relative max-h-[94vh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-amber-300/25 bg-[linear-gradient(160deg,#1a160e,#0b0d12_55%)] p-5 shadow-[0_30px_90px_-20px_rgba(0,0,0,0.9)] sm:rounded-3xl sm:p-7">
        <button type="button" onClick={later} aria-label="Close" className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-black/40 text-white/70 hover:text-white">
          ✕
        </button>

        {profile.hasLead ? (
          <>
            <p className="text-[0.68rem] font-bold uppercase tracking-[0.22em] text-amber-300">Step 2 of 2</p>
            <h2 id="profile-title" className="mt-1 text-2xl font-bold tracking-tight text-white">
              Link your wallet
            </h2>
            <p className="mt-1 text-sm text-white/60">One free signature connects this wallet to the profile you just filled in. No transaction, no cost.</p>
            <button type="button" onClick={() => void linkExisting()} disabled={busy} className="theme-button-primary mt-5 w-full rounded-xl px-5 py-3 text-sm font-bold disabled:opacity-60">
              {busy ? "Waiting for your wallet…" : "Sign & link my wallet"}
            </button>
            {error && <p className="mt-3 rounded-xl border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-200">{error}</p>}
          </>
        ) : (
          <>
            <p className="text-[0.68rem] font-bold uppercase tracking-[0.22em] text-amber-300">One time only</p>
            <h2 id="profile-title" className="mt-1 text-2xl font-bold tracking-tight text-white">
              Verify &amp; unlock
            </h2>
            <p className="mb-5 mt-1 text-sm text-white/60">Add your contact details so the team can reach you about rewards, prizes and support. Nothing here blocks your wallet.</p>
            <LeadForm
              variant="profile"
              submitLabel="Sign & save my profile"
              busyLabel="Waiting for your wallet…"
              onSubmit={saveProfile}
              footer={
                <button type="button" onClick={later} className="w-full text-center text-sm font-semibold text-white/50 underline underline-offset-4 hover:text-white">
                  Maybe later
                </button>
              }
            />
          </>
        )}
        {profile.hasLead && (
          <button type="button" onClick={later} className="mt-4 w-full text-center text-sm font-semibold text-white/50 underline underline-offset-4 hover:text-white">
            Maybe later
          </button>
        )}
      </div>
    </div>
  );
}
