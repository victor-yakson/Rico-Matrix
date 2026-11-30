"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { useAccount, useReadContracts } from "wagmi";
import { FRANCHISE_ADMIN_ADDRESS } from "@rico-matrix/contracts";
import { Header } from "../../components/Navigation/AppHeader";
import { AdminActionForm } from "../../components/Admin/AdminActionForm";
import { AdminStatus } from "../../components/Admin/AdminStatus";
import { CopyButton } from "../../components/Admin/CopyButton";
import { PendingRankClaims } from "../../components/Admin/PendingRankClaims";
import { UserLookup } from "../../components/Admin/UserLookup";
import { EventRegistrations } from "../../components/Admin/EventRegistrations";
import { FestivalWinners } from "../../components/Admin/FestivalWinners";
import { LeadsPipeline } from "../../components/Admin/LeadsPipeline";
import {
  ADMIN_SECTIONS,
  FESTIVAL_FUNDING_ACTIONS,
  RICO_CONTRACT,
  USDT_CONTRACT,
  USDT_FUNDING_ACTIONS,
  type AdminSection,
} from "../../components/Admin/adminConfig";

const TAB_STORAGE_KEY = "rico-admin-tab";
const LOOKUP_TAB_ID = "user-lookup";
const GUESTS_TAB_ID = "event-guests";
const WINNERS_TAB_ID = "festival-winners";
const LEADS_TAB_ID = "leads-pipeline";
const subscribeNoop = () => () => {};
const readSavedTab = () => {
  try {
    return window.localStorage.getItem(TAB_STORAGE_KEY);
  } catch {
    return null; // storage can be blocked; fall back to the first tab
  }
};

const sameAddress = (a?: string, b?: unknown) =>
  Boolean(a && typeof b === "string" && a.toLowerCase() === b.toLowerCase());

function SectionPanel({
  section,
  address,
}: {
  section: AdminSection;
  address?: `0x${string}`;
}) {
  const reads = useMemo(
    () =>
      section.status.map((read) => ({
        address: read.contract.address,
        abi: read.contract.abi,
        chainId: read.contract.chainId,
        functionName: read.fn,
        args: read.args,
      })),
    [section.status],
  );
  const { data: rawData, isLoading, refetch } = useReadContracts({
    contracts: reads as never,
    query: { refetchInterval: 30000 },
  });
  const data = rawData as readonly { status: string; result?: unknown }[] | undefined;

  const ownerIndex = section.status.findIndex((read) => read.fn === section.ownerFn);
  const pendingIndex = section.status.findIndex((read) => read.fn === section.pendingFn);
  const owner = ownerIndex >= 0 ? data?.[ownerIndex]?.result : undefined;
  const pending = pendingIndex >= 0 ? data?.[pendingIndex]?.result : undefined;
  const isOwner = section.ownerFn === null ? Boolean(address) : sameAddress(address, owner);
  const isPending = sameAddress(address, pending);

  const acceptFns = new Set(["acceptOwnership", "acceptAdmin"]);

  return (
    <div className="space-y-6">
      <div className="theme-panel-soft rounded-2xl p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold text-slate-50">{section.title}</h2>
            <p className="mt-1 text-sm text-slate-400">{section.summary}</p>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <a
                href={`https://bscscan.com/address/${section.contract.address}`}
                target="_blank"
                rel="noreferrer"
                className="break-all font-mono text-xs text-cyan-300 underline"
              >
                {section.contract.address}
              </a>
              <CopyButton value={section.contract.address} />
            </div>
          </div>
          <button
            type="button"
            onClick={() => void refetch()}
            className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:border-yellow-400"
          >
            Refresh
          </button>
        </div>

        {address && section.ownerFn && !isOwner && (
          <p className="mt-3 rounded-xl border border-amber-500/30 bg-amber-500/5 px-3 py-2 text-xs text-amber-200">
            {isPending
              ? "Your wallet is the pending owner. Accept below to take over this contract."
              : `Your wallet is not this contract's ${section.ownerFn}. You can read its settings, but every action below will be refused.`}
          </p>
        )}

        <div className="mt-4">
          <AdminStatus reads={section.status} results={data} loading={isLoading} />
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {section.id === "career" && (
          <div className="lg:col-span-2">
            <PendingRankClaims canAct={isOwner} />
          </div>
        )}
        {section.actions.map((action) => (
          <AdminActionForm
            key={`${section.id}-${action.fn}-${action.title}`}
            contract={section.contract}
            action={action}
            canCall={isOwner || (isPending && acceptFns.has(action.fn))}
            onDone={() => void refetch()}
          />
        ))}
        {section.id === "festival" &&
          FESTIVAL_FUNDING_ACTIONS.map((action) => (
            <AdminActionForm
              key={`festival-fund-${action.title}`}
              contract={RICO_CONTRACT}
              action={action}
              canCall={Boolean(address)}
              onDone={() => void refetch()}
            />
          ))}
        {section.id === "funding" &&
          USDT_FUNDING_ACTIONS.map((action) => (
            <AdminActionForm
              key={`usdt-${action.title}`}
              contract={USDT_CONTRACT}
              action={action}
              canCall={Boolean(address)}
              onDone={() => void refetch()}
            />
          ))}
      </div>
    </div>
  );
}

export default function AdminPage() {
  const router = useRouter();
  const { address, status } = useAccount();
  // False during SSR and hydration, true afterwards; wallet state is client-only.
  const mounted = useSyncExternalStore(subscribeNoop, () => true, () => false);

  // Only the deployer wallet may open this page. The gate cookie only says
  // "some wallet is connected", so the check has to happen here. It hides
  // the page; the contracts still refuse non-owner calls on their own.
  const walletSettled = mounted && status !== "connecting" && status !== "reconnecting";
  const isDeployer = sameAddress(address, FRANCHISE_ADMIN_ADDRESS);

  useEffect(() => {
    if (walletSettled && !isDeployer) {
      router.replace("/");
    }
  }, [isDeployer, router, walletSettled]);
  const savedTab = useSyncExternalStore(subscribeNoop, readSavedTab, () => null);
  const [chosenId, setChosenId] = useState<string | null>(null);

  const selectTab = (id: string) => {
    setChosenId(id);
    try {
      window.localStorage.setItem(TAB_STORAGE_KEY, id);
    } catch {
      // ignore
    }
  };

  const activeId = chosenId ?? savedTab;
  const showLookup = activeId === LOOKUP_TAB_ID;
  const showGuests = activeId === GUESTS_TAB_ID;
  const showWinners = activeId === WINNERS_TAB_ID;
  const showLeads = activeId === LEADS_TAB_ID;
  const active = ADMIN_SECTIONS.find((section) => section.id === activeId) ?? ADMIN_SECTIONS[0];

  return (
    <>
      <Header />
      <main className="theme-shell min-h-[calc(100vh-4rem)] px-4 py-8 sm:px-6">
        <div className="mx-auto max-w-6xl space-y-6">
          <div hidden={!isDeployer}>
            <p className="theme-kicker mb-2">Operator</p>
            <h1 className="theme-title text-3xl md:text-4xl">Franchise admin</h1>
            <p className="theme-copy mt-2 max-w-3xl text-sm">
              Owner controls for the RICO franchise contracts on BNB Smart Chain. These
              contracts are not verified on BscScan, so their write functions are only
              available here. Each call is checked against the chain before your wallet opens.
            </p>
          </div>

          {!walletSettled || !isDeployer ? (
            <div className="theme-panel-soft rounded-2xl p-4 text-sm text-slate-300">
              Checking wallet…
            </div>
          ) : (
            <>
              <nav
                className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0"
                aria-label="Contracts"
              >
                <button
                  type="button"
                  onClick={() => selectTab(LOOKUP_TAB_ID)}
                  className={`shrink-0 rounded-full border px-4 py-2 text-xs font-semibold transition ${
                    showLookup
                      ? "border-yellow-400 bg-yellow-400 text-black"
                      : "border-slate-700 text-slate-300 hover:border-yellow-400"
                  }`}
                >
                  User lookup
                </button>
                <button
                  type="button"
                  onClick={() => selectTab(GUESTS_TAB_ID)}
                  className={`shrink-0 rounded-full border px-4 py-2 text-xs font-semibold transition ${
                    showGuests
                      ? "border-yellow-400 bg-yellow-400 text-black"
                      : "border-slate-700 text-slate-300 hover:border-yellow-400"
                  }`}
                >
                  Event guests
                </button>
                <button
                  type="button"
                  onClick={() => selectTab(WINNERS_TAB_ID)}
                  className={`shrink-0 rounded-full border px-4 py-2 text-xs font-semibold transition ${
                    showWinners
                      ? "border-yellow-400 bg-yellow-400 text-black"
                      : "border-slate-700 text-slate-300 hover:border-yellow-400"
                  }`}
                >
                  Festival winners
                </button>
                <button
                  type="button"
                  onClick={() => selectTab(LEADS_TAB_ID)}
                  className={`shrink-0 rounded-full border px-4 py-2 text-xs font-semibold transition ${
                    showLeads
                      ? "border-yellow-400 bg-yellow-400 text-black"
                      : "border-slate-700 text-slate-300 hover:border-yellow-400"
                  }`}
                >
                  Leads
                </button>
                {ADMIN_SECTIONS.map((section) => (
                  <button
                    key={section.id}
                    type="button"
                    onClick={() => selectTab(section.id)}
                    className={`shrink-0 rounded-full border px-4 py-2 text-xs font-semibold transition ${
                      !showLookup && !showGuests && !showWinners && !showLeads && section.id === active.id
                        ? "border-yellow-400 bg-yellow-400 text-black"
                        : "border-slate-700 text-slate-300 hover:border-yellow-400"
                    }`}
                  >
                    {section.title}
                  </button>
                ))}
              </nav>

              {showLookup ? <UserLookup /> : showGuests ? <EventRegistrations /> : showWinners ? <FestivalWinners /> : showLeads ? <LeadsPipeline /> : <SectionPanel key={active.id} section={active} address={address} />}
            </>
          )}
        </div>
      </main>
    </>
  );
}
