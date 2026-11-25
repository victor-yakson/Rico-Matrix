"use client";

import { useCallback, useState } from "react";
import { toast } from "sonner";
import { useChainId, usePublicClient, useSwitchChain, useWriteContract } from "wagmi";
import { FRANCHISE_CHAIN_ID, festivalPromoContract } from "@rico-matrix/contracts";
import type { RewardDef } from "../../lib/festival";

/** Referees per transaction when recording (each one costs a few hub reads). */
const RECORD_CHUNK = 40;

const messageOf = (e: unknown) => {
  const err = e as { shortMessage?: string; message?: string };
  return (err.shortMessage ?? err.message ?? "Transaction failed").split("\n")[0];
};

/** Claim and record transactions for the promo contract. All are sent on BNB Smart Chain. */
export function useFestivalActions(onDone: () => void, onWin?: () => void) {
  const chainId = useChainId();
  const { switchChainAsync } = useSwitchChain();
  const { writeContractAsync } = useWriteContract();
  const client = usePublicClient({ chainId: FRANCHISE_CHAIN_ID });
  const [busy, setBusy] = useState<string | null>(null);

  const send = useCallback(
    async (id: string, title: string, write: () => Promise<`0x${string}`>) => {
      if (!festivalPromoContract || !client) return false;
      setBusy(id);
      const toastId = toast.loading(title, { description: "Confirm in your wallet." });
      try {
        if (chainId !== FRANCHISE_CHAIN_ID) await switchChainAsync({ chainId: FRANCHISE_CHAIN_ID });
        const hash = await write();
        toast.loading(title, { id: toastId, description: `Submitted ${hash.slice(0, 10)}…${hash.slice(-6)}` });
        const receipt = await client.waitForTransactionReceipt({ hash });
        if (receipt.status !== "success") throw new Error("The transaction was reverted.");
        toast.success(`${title}: done`, { id: toastId });
        return true;
      } catch (e) {
        toast.error(messageOf(e), { id: toastId, duration: 8_000 });
        return false;
      } finally {
        setBusy(null);
        onDone();
      }
    },
    [chainId, client, onDone, switchChainAsync],
  );

  const claim = useCallback(
    (reward: RewardDef) => {
      const c = festivalPromoContract;
      if (!c) return Promise.resolve(false);
      return send(`claim-${reward.key}`, `Claiming ${reward.title}`, () =>
        reward.key === "rico"
          ? writeContractAsync({ ...c, functionName: "claimRico" })
          : writeContractAsync({ ...c, functionName: "claimGift", args: [reward.index] }),
      ).then((done) => {
        if (done) onWin?.();
        return done;
      });
    },
    [onWin, send, writeContractAsync],
  );

  const record = useCallback(
    async (referees: string[]) => {
      const c = festivalPromoContract;
      if (!c || referees.length === 0) return false;
      for (let i = 0; i < referees.length; i += RECORD_CHUNK) {
        const chunk = referees.slice(i, i + RECORD_CHUNK) as `0x${string}`[];
        const part = `${Math.floor(i / RECORD_CHUNK) + 1}/${Math.ceil(referees.length / RECORD_CHUNK)}`;
        const done = await send("record", `Recording referrals (${part})`, () =>
          writeContractAsync({ ...c, functionName: "recordReferees", args: [chunk] }),
        );
        if (!done) return false;
      }
      return true;
    },
    [send, writeContractAsync],
  );

  return { busy, claim, record };
}
