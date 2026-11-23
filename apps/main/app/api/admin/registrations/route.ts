import { NextRequest, NextResponse } from "next/server";
import { ACTION_READ_REGISTRATIONS, verifyAdminRequest } from "@/lib/adminAuth";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

export const dynamic = "force-dynamic";

const PAGE = 1000;
const MAX_ROWS = 20000;

type Row = { id: number; code: string; full_name: string; phone: string; state: string; lga: string; created_at: string };

// Event guest list: names and phone numbers, so it is only returned to a request signed by the admin wallet.
export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => null)) as { issuedAt?: unknown; signature?: unknown } | null;
  const check = await verifyAdminRequest({ action: ACTION_READ_REGISTRATIONS, issuedAt: body?.issuedAt, signature: body?.signature });
  if (!check.ok) return NextResponse.json({ ok: false, error: check.error }, { status: check.status, headers: { "Cache-Control": "no-store" } });

  try {
    const db = getSupabaseAdmin();
    const rows: Row[] = [];
    for (let from = 0; from < MAX_ROWS; from += PAGE) {
      const { data, error } = await db
        .from("event_reservations")
        .select("id, code, full_name, phone, state, lga, created_at")
        .order("id", { ascending: false })
        .range(from, from + PAGE - 1);
      if (error) throw error;
      const page = (data ?? []) as Row[];
      rows.push(...page);
      if (page.length < PAGE) break;
    }
    return NextResponse.json({ ok: true, rows, asOf: Date.now() }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("event registrations read failed", error);
    return NextResponse.json({ ok: false, error: "Could not read the registrations right now." }, { status: 500, headers: { "Cache-Control": "no-store" } });
  }
}
