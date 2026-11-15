import { randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";

import { AREA_COUNCILS, EVENT_STATE, normalizeNgPhone } from "@/lib/event";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

export const dynamic = "force-dynamic";

// No look-alike characters (0/O, 1/I) so a code is easy to read out at the door.
const CODE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
const makeCode = () => {
  const bytes = randomBytes(6);
  let out = "";
  for (let i = 0; i < 6; i += 1) out += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  return `RICO-${out}`;
};

// Light per-instance throttle against scripted sign-ups.
const hits = new Map<string, number[]>();
const WINDOW_MS = 10 * 60 * 1000;
const MAX_PER_WINDOW = 8;
function limited(ip: string) {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 5000) hits.clear();
  return recent.length > MAX_PER_WINDOW;
}

const clean = (v: unknown, max: number) =>
  typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "";

const fail = (error: string, status = 400) => NextResponse.json({ ok: false, error }, { status });

export async function POST(request: NextRequest) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (limited(ip)) return fail("Too many attempts. Please try again in a few minutes.", 429);

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return fail("Invalid request.");

  // Hidden field that real people never fill in.
  if (clean((body as Record<string, unknown>).website, 50)) return NextResponse.json({ ok: true, code: makeCode() });

  const name = clean((body as Record<string, unknown>).name, 80);
  const phone = normalizeNgPhone(clean((body as Record<string, unknown>).phone, 20));
  const lga = clean((body as Record<string, unknown>).lga, 60);

  if (name.length < 3 || !name.includes(" ")) return fail("Enter your full name (first and last name).");
  if (!phone) return fail("Enter a valid Nigerian phone number, e.g. 08012345678.");
  if (!(AREA_COUNCILS as readonly string[]).includes(lga)) return fail("Choose your area council. The gala is for people living in Abuja.");

  try {
    const db = getSupabaseAdmin();

    const existing = await db.from("event_reservations").select("code").eq("phone", phone).maybeSingle();
    if (existing.error) throw existing.error;
    if (existing.data) {
      return NextResponse.json({ ok: true, alreadyRegistered: true, code: (existing.data as { code: string }).code });
    }

    for (let attempt = 0; attempt < 4; attempt += 1) {
      const code = makeCode();
      const { error } = await db.from("event_reservations").insert({ code, full_name: name, phone, state: EVENT_STATE, lga });
      if (!error) return NextResponse.json({ ok: true, code });
      if (error.code !== "23505") throw error;
      // Unique violation: either the code collided (retry) or the same number registered a moment ago.
      const again = await db.from("event_reservations").select("code").eq("phone", phone).maybeSingle();
      if (again.data) {
        return NextResponse.json({ ok: true, alreadyRegistered: true, code: (again.data as { code: string }).code });
      }
    }
    return fail("Could not complete your reservation. Please try again.", 500);
  } catch (error) {
    console.error("event registration failed", error);
    return fail("Reservations are temporarily unavailable. Please try again shortly.", 500);
  }
}
