import { after, NextResponse } from "next/server";
import { notifyIfPoolExhausted, readPromoPool } from "../../../../lib/promo-pool";

export const dynamic = "force-dynamic";

// How much of the promo pool has been used: RICO accrued by the farming vault since the promo opened.
export async function GET() {
  try {
    const pool = await readPromoPool();
    // Dashboards poll this, so it doubles as the check that tells the owner when the pool is full.
    if (pool.exhausted) after(() => notifyIfPoolExhausted(pool));
    return NextResponse.json(
      { ok: true, ...pool },
      { headers: { "Cache-Control": "public, s-maxage=10, stale-while-revalidate=30" } },
    );
  } catch {
    return NextResponse.json({ ok: false }, { status: 502 });
  }
}
