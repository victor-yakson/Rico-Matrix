import { after, NextRequest, NextResponse } from "next/server";
import type { Hex } from "viem";

import {
  sendMatrixContractAlert,
  type MatrixAlertAction,
} from "@/lib/telegram-contract-alerts";
import { checkPromoPool } from "@/lib/promo-pool";

export const dynamic = "force-dynamic";

function isMatrixAlertAction(value: unknown): value is MatrixAlertAction {
  return (
    value === "registration" ||
    value === "chapter-upgrade" ||
    value === "royalty-claim"
  );
}

function isHexHash(value: unknown): value is Hex {
  return typeof value === "string" && /^0x[a-fA-F0-9]{64}$/.test(value);
}

function isSupportedChainId(value: unknown): value is number {
  const chainId = Number(value);
  return (
    chainId === 1 ||
    chainId === 56 ||
    chainId === 137 ||
    chainId === 8453
  );
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const action = body?.action;
    const txHash = body?.txHash;
    const chainId = Number(body?.chainId ?? 56);

    if (!isMatrixAlertAction(action)) {
      return NextResponse.json(
        { ok: false, error: "Invalid or missing action." },
        { status: 400 },
      );
    }

    if (!isHexHash(txHash)) {
      return NextResponse.json(
        { ok: false, error: "Invalid or missing transaction hash." },
        { status: 400 },
      );
    }

    if (!isSupportedChainId(chainId)) {
      return NextResponse.json(
        { ok: false, error: "Unsupported chain for contract alert." },
        { status: 400 },
      );
    }

    // Only production posts to the live Telegram group. Local and preview runs (e.g. against a
    // forked chain) build the message and return it instead, unless explicitly enabled.
    const dryRun =
      process.env.NODE_ENV !== "production" && process.env.TELEGRAM_ALERTS_IN_DEV !== "1";

    const result = await sendMatrixContractAlert({
      action,
      txHash,
      chainId,
      dryRun,
    });

    // Every purchase can use up the 2X giveaway pool, so check it after each one.
    if (!dryRun && action !== "royalty-claim") after(() => checkPromoPool());

    return NextResponse.json(result);
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Failed to send Telegram contract alert.";

    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
