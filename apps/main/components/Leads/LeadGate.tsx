"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAccount } from "wagmi";
import { useConnectModal } from "@rainbow-me/rainbowkit";
import type { LeadMe, WalletProfileStatus } from "../../lib/leads";
import { LEAD_REF_KEY, captureLeadParams, fetchLeadMe, getJson, postJson } from "../../lib/leadsClient";
import { LeadForm, type LeadFormValues } from "./LeadForm";

// The pre-wallet gate. Anything that would open the wallet-connect window goes through `require` first: a visitor who has
// not filled in the quick profile sees it before they can connect. Wallets that are already connected are never blocked;
// they get the one-time "Verify & Unlock" prompt instead (see ProfileSyncPrompt).

// Remembered in this browser once a wallet with a profile has connected, so reconnecting never asks for the form again
// (the cookie can be missing: a different browser profile, cleared site data, or a wallet verified through the prompt).
const KNOWN_KEY = "rico_known_member";
const isKnown = () => {
  try {
    return window.localStorage.getItem(KNOWN_KEY) === "1";
  } catch {
    return false;
  }
};
const rememberKnown = () => {
  try {
    window.localStorage.setItem(KNOWN_KEY, "1");
  } catch {
    // storage can be blocked; the cookie still covers most people
  }
};

export type WalletProfile = { linked: boolean | null; hasLead: boolean };

/**
 * What the connected wallet needs, decided from three facts: does this wallet have a profile, does this browser hold one,
 * and is that one linked to this same wallet.
 *  - none:     no wallet connected
 *  - checking: still finding out
 *  - ready:    this wallet already has a profile. Nothing to ask.
 *  - link:     this browser has a profile that is not linked to any wallet yet. One signature links it.
 *  - other:    this browser's profile is linked to a DIFFERENT wallet than the one just connected.
 *  - new:      neither this wallet nor this browser has a profile. Ask for the details (Verify & unlock).
 */
export type WalletState = "none" | "checking" | "ready" | "link" | "other" | "new";

type GateCtx = {
  /** Runs `proceed` straight away if this browser has submitted the quick profile; otherwise shows the form first. */
  require: (proceed: () => void) => void;
  me: LeadMe | null;
  /** The referrer holding the 30-day lock for this browser's lead (a wallet), if any. */
  lockedReferrer: string | null;
  /** Whether the connected wallet already has a profile on file. */
  profile: WalletProfile;
  walletState: WalletState;
  /** The wallet this browser's profile is linked to, when there is one. */
  linkedWallet: string | null;
  profileOpen: boolean;
  openProfile: () => void;
  closeProfile: () => void;
  refreshMe: () => Promise<void>;
  refreshProfile: () => Promise<void>;
};

const Ctx = createContext<GateCtx>({
  require: (proceed) => proceed(), // outside the provider (other apps, tests): never block
  me: null,
  lockedReferrer: null,
  profile: { linked: null, hasLead: false },
  walletState: "none",
  linkedWallet: null,
  profileOpen: false,
  openProfile: () => {},
  closeProfile: () => {},
  refreshMe: async () => {},
  refreshProfile: async () => {},
});

export const useLeadGate = () => useContext(Ctx);

/** The wallet-connect opener, with the gate in front of it. Undefined when a wallet is already connected. */
export function useGatedConnect() {
  const { openConnectModal } = useConnectModal();
  const gate = useLeadGate();
  return useMemo(() => (openConnectModal ? () => gate.require(openConnectModal) : undefined), [openConnectModal, gate]);
}

const ME_KEY = ["lead", "me"] as const;

export function LeadGateProvider({ children }: { children: ReactNode }) {
  const { address } = useAccount();
  const qc = useQueryClient();
  const [profileOpen, setProfileOpen] = useState(false);
  const [gateOpen, setGateOpen] = useState(false);
  const pending = useRef<(() => void) | null>(null);

  // Has this browser filled in the quick profile, and who holds the lock on its referrer?
  const meQuery = useQuery({ queryKey: ME_KEY, queryFn: async () => (await fetchLeadMe()) ?? null, staleTime: 60_000 });
  const me = meQuery.data ?? null;

  // Does the connected wallet already have a profile?
  const profileQuery = useQuery({
    queryKey: ["lead", "profile", address],
    queryFn: async () => {
      const status = (await getJson<WalletProfileStatus>(`/api/leads/profile?wallet=${address}`)) ?? null;
      if (status?.linked) rememberKnown();
      return status;
    },
    enabled: Boolean(address),
    staleTime: 30_000,
  });
  const profileData = address ? profileQuery.data : undefined;
  const profile = useMemo<WalletProfile>(() => (profileData ? { linked: profileData.linked, hasLead: profileData.hasLead } : { linked: null, hasLead: false }), [profileData]);

  const refreshMe = useCallback(async () => {
    await qc.refetchQueries({ queryKey: ME_KEY });
  }, [qc]);
  const refreshProfile = useCallback(async () => {
    await qc.refetchQueries({ queryKey: ["lead", "profile"] });
  }, [qc]);

  const require = useCallback(
    (proceed: () => void) => {
      void (async () => {
        let current = qc.getQueryData<LeadMe | null>(ME_KEY);
        if (current === undefined) current = await qc.fetchQuery({ queryKey: ME_KEY, queryFn: async () => (await fetchLeadMe()) ?? null }); // clicked before the first check came back
        if (current?.hasLead || isKnown()) return proceed();
        pending.current = proceed;
        setGateOpen(true);
      })();
    },
    [qc],
  );

  const walletState = useMemo<WalletState>(() => {
    if (!address) return "none";
    if (profile.linked === null || !me) return "checking";
    if (profile.linked) return "ready";
    if (!me.hasLead) return "new";
    if (!me.linked) return "link";
    return me.linkedWallet?.toLowerCase() === address.toLowerCase() ? "checking" : "other";
  }, [address, profile.linked, me]);

  // The 30-day referrer lock belongs to this browser's profile. It must not follow a different wallet that was connected
  // here (a shared phone, a second wallet), or that wallet's registration would credit someone else's referrer.
  const foreignProfile = Boolean(address && me?.linked && me.linkedWallet && me.linkedWallet.toLowerCase() !== address.toLowerCase());
  const lockedReferrer = foreignProfile ? null : (me?.lockedReferrer ?? null);

  const value = useMemo<GateCtx>(
    () => ({
      require,
      me,
      lockedReferrer,
      walletState,
      linkedWallet: me?.linkedWallet ?? null,
      profile,
      profileOpen,
      openProfile: () => setProfileOpen(true),
      closeProfile: () => setProfileOpen(false),
      refreshMe,
      refreshProfile,
    }),
    [require, me, lockedReferrer, walletState, profile, profileOpen, refreshMe, refreshProfile],
  );

  const done = async () => {
    await refreshMe();
    setGateOpen(false);
    const go = pending.current;
    pending.current = null;
    go?.();
  };

  // "Already signed up": connect without the form. The wallet is checked once it connects, and anyone without a profile is
  // asked for it then (the verify prompt, and before they can register), so nothing is skipped for good. Only a wallet the server
  // confirms has a profile is remembered (see profileQuery).
  const returning = () => {
    setGateOpen(false);
    const go = pending.current;
    pending.current = null;
    go?.();
  };

  return (
    <Ctx.Provider value={value}>
      {children}
      {gateOpen && (
        <GateModal
          onClose={() => {
            pending.current = null;
            setGateOpen(false);
          }}
          onDone={done}
          onReturning={returning}
        />
      )}
    </Ctx.Provider>
  );
}

function GateModal({ onClose, onDone, onReturning }: { onClose: () => void; onDone: () => Promise<void>; onReturning: () => void }) {
  // Read once when the form opens: the referral code and channel that came with the link.
  const [params, setParams] = useState(() => captureLeadParams());

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  const submit = async (values: LeadFormValues) => {
    const res = await postJson<{ duplicate: boolean }>("/api/leads", { ...values, src: params.src });
    if (!res.ok) {
      if (res.field === "ref" && params.ref) {
        // The code from the link did not check out: let the visitor correct or clear it instead of trapping them.
        try {
          window.localStorage.removeItem(LEAD_REF_KEY);
        } catch {
          // ignore
        }
        setParams((p) => ({ ...p, ref: "" }));
      }
      return { error: res.error, field: res.field };
    }
    toast.success(res.data.duplicate ? "Welcome back. We already had your details." : "Thanks! Now connect your wallet.");
    await onDone();
  };

  return (
    <div className="fixed inset-0 z-[1000] flex items-end justify-center bg-black/80 p-0 backdrop-blur-sm sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-labelledby="lead-gate-title">
      <div className="relative max-h-[94vh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-amber-300/25 bg-[linear-gradient(160deg,#1a160e,#0b0d12_55%)] p-5 shadow-[0_30px_90px_-20px_rgba(0,0,0,0.9)] sm:rounded-3xl sm:p-7">
        <button type="button" onClick={onClose} aria-label="Close" className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-black/40 text-white/70 hover:text-white">
          ✕
        </button>
        <p className="text-[0.68rem] font-bold uppercase tracking-[0.22em] text-amber-300">Step 1 of 2</p>
        <h2 id="lead-gate-title" className="mt-1 text-2xl font-bold tracking-tight text-white">
          Quick profile
        </h2>
        <p className="mt-1 text-sm text-white/60">One minute, no password. Then you can connect your wallet.</p>
        <button
          type="button"
          onClick={onReturning}
          className="mb-5 mt-3 flex w-full items-center justify-between gap-3 rounded-xl border border-white/12 bg-white/[0.04] px-3.5 py-2.5 text-left text-sm text-white/80 transition hover:border-amber-300/50 hover:bg-white/[0.07] active:scale-[0.99]"
        >
          <span>
            <b className="font-semibold text-white">Already signed up?</b> <span className="text-white/60">Just connect your wallet.</span>
          </span>
          <span aria-hidden="true" className="text-amber-300">→</span>
        </button>
        <LeadForm
          variant="gate"
          linkedRef={params.ref || undefined}
          submitLabel="Continue to wallet →"
          busyLabel="Saving…"
          onSubmit={submit}
          footer={<p className="text-center text-xs text-white/40">Your details are used only by the RicoMatrix team to help you get started.</p>}
        />
      </div>
    </div>
  );
}
