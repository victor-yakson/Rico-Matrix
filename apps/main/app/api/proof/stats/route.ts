import { NextResponse } from "next/server";
import { getTotalLicenses } from "../../../../lib/lookup";

export const dynamic = "force-dynamic";

// Public read-only: how many users (licenses) exist right now.
export async function GET() {
  try {
    const totalLicenses = await getTotalLicenses();
    return NextResponse.json({ ok: true, totalLicenses }, { headers: { "Cache-Control": "public, max-age=60" } });
  } catch (error) {
    const message = error instanceof Error ? error.message.split("\n")[0] : "Could not read the chain.";
    return NextResponse.json({ ok: false, error: message }, { status: 502 });
  }
}
