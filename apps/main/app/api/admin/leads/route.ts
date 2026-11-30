import { NextRequest, NextResponse } from "next/server";
import { ACTION_LEADS_ADMIN, verifyAdminRequest } from "@/lib/adminAuth";
import { fail, failFrom, NO_STORE, readBody } from "@/lib/leadsApi";
import { adminEvents, adminList, adminOverview, adminSync, adminUpdate, listClosers, saveCloser, LeadError } from "@/lib/leadsServer";

export const dynamic = "force-dynamic";

const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : undefined);

// The closing pipeline for management: overview numbers, the lead list, closers, status changes and chain sync.
// Everything here is private (names, phones, emails), so every call must be signed by the admin wallet within 5 minutes.
export async function POST(req: NextRequest) {
  const body = await readBody(req);
  if (!body) return fail("Invalid request.", 400);

  const check = await verifyAdminRequest({ action: ACTION_LEADS_ADMIN, issuedAt: body.issuedAt, signature: body.signature });
  if (!check.ok) return fail(check.error, check.status);

  const ok = (data: Record<string, unknown>) => NextResponse.json({ ok: true, ...data }, { headers: NO_STORE });
  try {
    switch (body.op) {
      case "overview":
        return ok({ overview: await adminOverview(), closers: await listClosers() });
      case "list":
        return ok(
          await adminList({
            status: str(body.status),
            src: str(body.src),
            closerId: str(body.closerId),
            q: str(body.q),
            from: str(body.from),
            to: str(body.to),
            limit: Number(body.limit) || 100,
            offset: Number(body.offset) || 0,
          }),
        );
      case "events":
        if (!str(body.id)) throw new LeadError("Missing lead id.", 400);
        return ok({ events: await adminEvents(String(body.id)) });
      case "update":
        if (!str(body.id)) throw new LeadError("Missing lead id.", 400);
        return ok({
          lead: await adminUpdate(
            {
              id: String(body.id),
              status: typeof body.status === "string" ? body.status : undefined,
              quality: typeof body.quality === "string" ? body.quality : undefined,
              closerId: body.closerId === null ? null : typeof body.closerId === "string" ? body.closerId : undefined,
              note: typeof body.note === "string" ? body.note : undefined,
            },
            "admin",
          ),
        });
      case "closers":
        return ok({ closers: await listClosers() });
      case "closer.save":
        await saveCloser({
          id: str(body.id),
          name: String(body.name ?? ""),
          telegramChatId: typeof body.telegramChatId === "string" ? body.telegramChatId : null,
          active: typeof body.active === "boolean" ? body.active : undefined,
        });
        return ok({ closers: await listClosers() });
      case "sync":
        return ok(await adminSync(Number(body.limit) || 150));
      default:
        return fail("Unknown request.", 400);
    }
  } catch (e) {
    return failFrom(e, "admin leads");
  }
}
