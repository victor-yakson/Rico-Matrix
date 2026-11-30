import "server-only";

import { NextRequest, NextResponse } from "next/server";
import { LeadError } from "./leadsServer";

// Small helpers shared by the lead API routes.

export const NO_STORE = { "Cache-Control": "no-store" };

export const fail = (error: string, status: number, field?: string) => NextResponse.json({ ok: false, error, field }, { status, headers: NO_STORE });

export const ipOf = (req: NextRequest) => req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";

export async function readBody(req: NextRequest): Promise<Record<string, unknown> | null> {
  const body = (await req.json().catch(() => null)) as unknown;
  return body && typeof body === "object" && !Array.isArray(body) ? (body as Record<string, unknown>) : null;
}

/** Turns anything thrown inside a route into a clean response. Database and chain details stay in the server log. */
export function failFrom(error: unknown, what: string) {
  if (error instanceof LeadError) return fail(error.message, error.status, error.field);
  console.error(`${what} failed`, error);
  return fail("Something went wrong on our side. Please try again shortly.", 500);
}
