import { NextRequest, NextResponse } from "next/server";
import { isAddress } from "viem";
import { getLastPackageAt } from "../../../../lib/lookup";

export const dynamic = "force-dynamic";

// Unix seconds of the wallet's latest package event, or null when it has none on the current contracts.
export async function GET(req: NextRequest) {
  const address = req.nextUrl.searchParams.get("address")?.trim() ?? "";
  if (!isAddress(address)) return NextResponse.json({ ok: false, error: "Invalid address" }, { status: 400 });
  const lastPackageAt = await getLastPackageAt(address);
  return NextResponse.json({ ok: true, lastPackageAt }, { headers: { "Cache-Control": "private, max-age=60" } });
}
