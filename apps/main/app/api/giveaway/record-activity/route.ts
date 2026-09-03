import { NextRequest, NextResponse } from "next/server";
import type { Hex } from "viem";

import {
  recordGiveawayActivity,
  type GiveawayRelayAction,
} from "@/lib/giveaway-relay";

export const dynamic = "force-dynamic";

function isGiveawayRelayAction(value: unknown): value is GiveawayRelayAction {
  return value === "registration" || value === "chapter-upgrade";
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

    if (!isGiveawayRelayAction(action)) {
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
        { ok: false, error: "Unsupported chain for giveaway relay." },
        { status: 400 },
      );
    }

    const result = await recordGiveawayActivity({
      action,
      txHash,
      chainId,
    });

    return NextResponse.json(result);
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Failed to record giveaway activity.";

    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
