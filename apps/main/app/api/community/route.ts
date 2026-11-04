import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

// Public member counts for the community Telegram chats, for the landing page's join card.
const CHATS = { group: "@ricomatrixdapp", channel: "@earnrico" } as const;
const TTL_MS = 10 * 60 * 1000;

type Counts = { group: number | null; channel: number | null };
let cache: { at: number; counts: Counts } | null = null;

async function memberCount(chat: string): Promise<number | null> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) return null;
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/getChatMemberCount?chat_id=${encodeURIComponent(chat)}`, {
      cache: "no-store",
      signal: AbortSignal.timeout(6000),
    });
    const json = (await res.json()) as { ok?: boolean; result?: number };
    return json.ok && typeof json.result === "number" ? json.result : null;
  } catch {
    return null;
  }
}

export async function GET() {
  if (!cache || Date.now() - cache.at > TTL_MS) {
    const [group, channel] = await Promise.all([memberCount(CHATS.group), memberCount(CHATS.channel)]);
    cache = { at: Date.now(), counts: { group, channel } };
  }
  return NextResponse.json(cache.counts, { headers: { "Cache-Control": "public, max-age=300, s-maxage=600" } });
}
