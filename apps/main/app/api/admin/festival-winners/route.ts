import { NextRequest, NextResponse } from "next/server";
import { ACTION_READ_FESTIVAL_WINNERS, verifyAdminRequest } from "@/lib/adminAuth";
import { allContacts } from "@/lib/festivalContactServer";
import { getWinnerWallets } from "@/lib/festivalServer";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };

// Festival prize winners with their saved contact details (name, phone, email). Private, so it is only returned to a
// request signed by the admin wallet within the last 5 minutes.
export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => null)) as { issuedAt?: unknown; signature?: unknown } | null;
  const check = await verifyAdminRequest({ action: ACTION_READ_FESTIVAL_WINNERS, issuedAt: body?.issuedAt, signature: body?.signature });
  if (!check.ok) return NextResponse.json({ ok: false, error: check.error }, { status: check.status, headers: NO_STORE });

  try {
    const [{ live, winners }, contacts] = await Promise.all([getWinnerWallets(), allContacts()]);
    const byWallet = new Map(contacts.map((c) => [c.wallet.toLowerCase(), c]));
    const rows = winners.map((w) => {
      const c = byWallet.get(w.wallet);
      return { ...w, contact: c ? { name: c.full_name, phone: c.phone, email: c.email, updatedAt: c.updated_at } : null };
    });
    return NextResponse.json(
      {
        ok: true,
        live,
        winners: rows,
        contactsTotal: contacts.length,
        missingContact: new Set(rows.filter((r) => !r.contact).map((r) => r.wallet)).size,
        asOf: Date.now(),
      },
      { headers: NO_STORE },
    );
  } catch (error) {
    console.error("festival winners read failed", error);
    return NextResponse.json({ ok: false, error: "Could not read the winners right now." }, { status: 500, headers: NO_STORE });
  }
}
