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

export type WalletProfile = { linked: boolean | null; hasLead: boolean };

type GateCtx = {
  /** Runs `proceed` straight away if this browser has submitted the quick profile; otherwise shows the form first. */
  require: (proceed: () => void) => void;
  me: LeadMe | null;
  /** The referrer holding the 30-day lock for this browser's lead (a wallet), if any. */
  lockedReferrer: string | null;
  /** Whether the connected wallet already has a profile on file. */
  profile: WalletProfile;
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
    queryFn: async () => (await getJson<WalletProfileStatus>(`/api/leads/profile?wallet=${address}`)) ?? null,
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
        if (current?.hasLead) return proceed();
        pending.current = proceed;
        setGateOpen(true);
      })();
    },
    [qc],
  );

  const value = useMemo<GateCtx>(
    () => ({
      require,
      me,
      lockedReferrer: me?.lockedReferrer ?? null,
      profile,
      profileOpen,
      openProfile: () => setProfileOpen(true),
      closeProfile: () => setProfileOpen(false),
      refreshMe,
      refreshProfile,
    }),
    [require, me, profile, profileOpen, refreshMe, refreshProfile],
  );

  const done = async () => {
    await refreshMe();
    setGateOpen(false);
    const go = pending.current;
    pending.current = null;
    go?.();
  };

  return (
    <Ctx.Provider value={value}>
      {children}
      {gateOpen && <GateModal onClose={() => { pending.current = null; setGateOpen(false); }} onDone={done} />}
    </Ctx.Provider>
  );
}

function GateModal({ onClose, onDone }: { onClose: () => void; onDone: () => Promise<void> }) {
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
        <p className="mb-5 mt-1 text-sm text-white/60">One minute, no password. Then you can connect your wallet.</p>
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
