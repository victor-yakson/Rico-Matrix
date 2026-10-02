"use client";

import { useCallback, useState } from "react";
import { toast } from "sonner";
import { useAccount, useChainId, usePublicClient } from "wagmi";
import {
  useChapterGate,
  useLegacyHoldings,
  useMigrationActions,
  useMigrationStatus,
} from "@rico-matrix/contracts";

import { MigrationView, type MigrationActionKey } from "./MigrationView";

const HUB_CHAIN_ID = 56;

/**
 * The migration UI. This is the only place in the monorepo that sends a
 * migration transaction — the main app links here rather than duplicating the
 * write path, so the two can never disagree about the flow.
 */
export const MigrationFlow = () => {
  const { isConnected } = useAccount();
  const chainId = useChainId();
  const publicClient = usePublicClient({ chainId: HUB_CHAIN_ID });
  const status = useMigrationStatus();
  const actions = useMigrationActions();
  // Only read directly while the migrators are not deployed.
  const upcoming = useLegacyHoldings(!status.live);
  const [pending, setPending] = useState<MigrationActionKey | null>(null);
  // Must have advanced a chapter since the cutoff to migrate.
  const gate = useChapterGate();

  /**
   * One wrapper for every write: guards the chain, waits for the receipt,
   * refetches, and turns a custom-error revert into something readable.
   */
  const run = useCallback(
    async (key: MigrationActionKey, label: string, call: () => Promise<`0x${string}`>) => {
      if (chainId !== HUB_CHAIN_ID) {
        toast.error("Switch your wallet to BNB Smart Chain to migrate.");
        return;
      }
      if (!publicClient) {
        toast.error("BSC client unavailable. Reconnect your wallet.");
        return;
      }

      setPending(key);
      const id = `migrate-${key}`;
      try {
        toast.info(label, { id, description: "Confirm in your wallet." });
        const hash = await call();
        toast.loading("Transaction submitted", { id, description: `${hash.slice(0, 10)}…${hash.slice(-8)}` });

        const receipt = await publicClient.waitForTransactionReceipt({ hash, confirmations: 1 });
        if (receipt.status !== "success") throw new Error("Transaction reverted.");

        toast.success(`${label.replace(/…$/, "")} confirmed.`, { id });
        await status.refetch();
      } catch (error) {
        const short = (error as { shortMessage?: string })?.shortMessage;
        toast.error(short || (error instanceof Error ? error.message : "Transaction failed."), {
          id,
          duration: 8_000,
        });
      } finally {
        setPending(null);
      }
    },
    [chainId, publicClient, status],
  );

  return (
    <MigrationView
      gate={gate}
      status={status}
      upcoming={upcoming}
      connected={isConnected}
      wrongChain={chainId !== HUB_CHAIN_ID}
      pending={pending}
      onApproveTokens={(amount) =>
        void run("approve-token", "Approving the migrator…", () => actions.approveTokenMigrator(amount))
      }
      onMigrateTokens={(amount, all) =>
        void run("migrate-token", "Migrating your RICO…", () =>
          all ? actions.migrateAllTokens() : actions.migrateTokens(amount),
        )
      }
      onSnapshot={() => void run("snapshot", "Snapshotting your positions…", actions.snapshotStakes)}
      onUnstakeLegacy={(index) =>
        void run(`unstake-${index}`, `Unstaking position #${index + 1}…`, () => actions.unstakeLegacy(index))
      }
      onApproveStake={(amount) =>
        void run("approve-stake", "Approving the stake migrator…", () => actions.approveStakingMigrator(amount))
      }
      onMigrateStake={(amount) =>
        void run("migrate-stake", "Migrating your stake…", () => actions.migrateStakes(amount))
      }
    />
  );
};
