"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { toast } from "sonner";
import { useAccount, useDisconnect, useSignMessage } from "wagmi";
import { LEAD_ACTIONS, leadMessage, signableFields } from "../../lib/leads";
import { postJson, walletErrorMessage, captureLeadParams } from "../../lib/leadsClient";
import { useNow } from "../Festival/format";
import { useLeadGate } from "./LeadGate";
import { LeadForm, type LeadFormValues } from "./LeadForm";

// "Verify & Unlock": what a connected wallet is asked for, depending on who it is (see WalletState in LeadGate):
//   link  - this browser already filled in the quick profile: one free signature links the wallet to it.
//   other - this browser's profile belongs to a different wallet: say so, and let them switch back or add this wallet's own.
//   new   - nothing on file for this wallet or browser: ask for the details once.
// It never blocks the contract and can be put off for a day. A wallet that already has a profile is never asked.

const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;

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
  const { disconnect } = useDisconnect();
  const [ownProfile, setOwnProfile] = useState(false); // "other" case: the visitor chose to add a profile for this wallet
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Hidden on the server and until the clock is known, so nothing flashes before the saved choice is read.
  const until = useSyncExternalStore(subscribe, () => (address ? snoozedUntil(address) : 0), () => Number.MAX_SAFE_INTEGER);
  const now = useNow();
  const snoozed = now === 0 || now < until;

  const { walletState, linkedWallet, profileOpen, closeProfile, refreshProfile, refreshMe } = gate;
  const quiet = pathname === "/join"; // the page that is itself the form
  const forced = profileOpen;
  const needsProfile = walletState === "link" || walletState === "other" || walletState === "new";
  const show = Boolean(address) && needsProfile && !quiet && (forced || !snoozed);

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

        {walletState === "link" && (
          <>
            <p className="text-[0.68rem] font-bold uppercase tracking-[0.22em] text-amber-300">Step 2 of 2</p>
            <h2 id="profile-title" className="mt-1 text-2xl font-bold tracking-tight text-white">
              Link your wallet
            </h2>
            <p className="mt-1 text-sm text-white/60">One free signature connects wallet {short(address)} to the profile you just filled in. No transaction, no cost.</p>
            <button type="button" onClick={() => void linkExisting()} disabled={busy} className="theme-button-primary mt-5 h-12 w-full rounded-xl px-5 text-[0.95rem] font-bold disabled:opacity-60">
              {busy ? "Waiting for your wallet…" : "Sign & link my wallet"}
            </button>
            {error && <p className="mt-3 rounded-xl border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-200">{error}</p>}
            <button type="button" onClick={later} className="mt-4 w-full text-center text-sm font-semibold text-white/50 underline underline-offset-4 hover:text-white">
              Maybe later
            </button>
          </>
        )}

        {walletState === "other" && !ownProfile && (
          <>
            <p className="text-[0.68rem] font-bold uppercase tracking-[0.22em] text-amber-300">Different wallet</p>
            <h2 id="profile-title" className="mt-1 text-2xl font-bold tracking-tight text-white">
              This is not your profile wallet
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-white/65">
              The profile saved on this device belongs to wallet <b className="font-mono text-amber-200">{linkedWallet ? short(linkedWallet) : "another wallet"}</b>. You have connected{" "}
              <b className="font-mono text-white">{short(address)}</b>, which has no profile yet.
            </p>
            <div className="mt-5 space-y-2.5">
              <button
                type="button"
                onClick={() => {
                  closeProfile();
                  disconnect();
                  toast.message(`Disconnected. Connect ${linkedWallet ? short(linkedWallet) : "your profile wallet"} to continue.`);
                }}
                className="theme-button-primary h-12 w-full rounded-xl px-5 text-[0.95rem] font-bold"
              >
                Switch back to my profile wallet
              </button>
              <button type="button" onClick={() => setOwnProfile(true)} className="h-12 w-full rounded-xl border border-white/15 bg-white/[0.05] px-5 text-[0.95rem] font-semibold text-white/85 transition hover:bg-white/10">
                This wallet is also mine: add its details
              </button>
            </div>
            <p className="mt-3 text-xs text-white/45">Each wallet has its own profile, with its own phone number and email.</p>
            <button type="button" onClick={later} className="mt-3 w-full text-center text-sm font-semibold text-white/50 underline underline-offset-4 hover:text-white">
              Maybe later
            </button>
          </>
        )}

        {(walletState === "new" || (walletState === "other" && ownProfile)) && (
          <>
            <p className="text-[0.68rem] font-bold uppercase tracking-[0.22em] text-amber-300">{walletState === "other" ? "This wallet" : "One time only"}</p>
            <h2 id="profile-title" className="mt-1 text-2xl font-bold tracking-tight text-white">
              Verify &amp; unlock
            </h2>
            <p className="mb-5 mt-1 text-sm text-white/60">
              {walletState === "other"
                ? "Use a phone number and email that are not already on another profile. Nothing here blocks your wallet."
                : "Add your contact details so the team can reach you about rewards, prizes and support. Nothing here blocks your wallet."}
            </p>
            <LeadForm
              variant="profile"
              submitLabel="Sign & save my profile"
              busyLabel="Waiting for your wallet…"
              onSubmit={saveProfile}
              footer={
                <button type="button" onClick={walletState === "other" ? () => setOwnProfile(false) : later} className="w-full text-center text-sm font-semibold text-white/50 underline underline-offset-4 hover:text-white">
                  {walletState === "other" ? "Back" : "Maybe later"}
                </button>
              }
            />
          </>
        )}
      </div>
    </div>
  );
}
