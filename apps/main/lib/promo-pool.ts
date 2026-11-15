import "server-only";

import { formatUnits } from "viem";
import { FRANCHISE_FARMING_VAULT_ABI, FRANCHISE_FARMING_VAULT_ADDRESS } from "@rico-matrix/contracts";
import { lookupClient } from "./lookup";
import { RICO_PROMO } from "./promo";
import { getSupabaseAdmin } from "./supabase-admin";

export type PromoPoolState = { used: number; pool: number; exhausted: boolean };

/** RICO accrued by the farming vault since the promo opened, capped at the pool. */
export async function readPromoPool(): Promise<PromoPoolState> {
  const state = (await lookupClient.readContract({
    address: FRANCHISE_FARMING_VAULT_ADDRESS,
    abi: FRANCHISE_FARMING_VAULT_ABI,
    functionName: "getFarmingSupplyState",
  })) as readonly [bigint, bigint, bigint, bigint];
  const accrued = Number(formatUnits(state[0], 18));
  const used = Math.min(RICO_PROMO.poolRico, Math.max(0, accrued - RICO_PROMO.startAccrued));
  return { used, pool: RICO_PROMO.poolRico, exhausted: used >= RICO_PROMO.poolRico };
}

// Telegram chat of @web3DarkKnight, who is told when the pool is used up. A chat ID is not a secret.
// TELEGRAM_PROMO_ALERT_CHAT_ID overrides it.
const DEFAULT_ALERT_CHAT_ID = "5619665635";

const ALERT_KEY = `rico-2x-pool-exhausted:${RICO_PROMO.endsAt}`;
let sentInThisInstance = false;

// Only inside the promo window, so a stale starting value can't raise a false alarm before launch.
const promoIsLive = () => {
  const now = Date.now();
  return now < RICO_PROMO.endsAt && now >= RICO_PROMO.endsAt - RICO_PROMO.durationMs;
};

// Claims the alert in Supabase (promo_alerts.alert_key is the primary key) so only one server instance
// sends it. If the table doesn't exist yet this falls back to a flag held in memory, which can repeat
// once per server instance.
async function claimAlert(): Promise<"claimed" | "taken" | "unavailable"> {
  try {
    const { error } = await getSupabaseAdmin().from("promo_alerts").insert({ alert_key: ALERT_KEY });
    if (!error) return "claimed";
    return error.code === "23505" ? "taken" : "unavailable";
  } catch {
    return "unavailable";
  }
}

async function releaseAlert() {
  try {
    await getSupabaseAdmin().from("promo_alerts").delete().eq("alert_key", ALERT_KEY);
  } catch {
    // ignore
  }
}

async function sendTelegram(chatId: string, text: string) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) throw new Error("Missing TELEGRAM_BOT_TOKEN.");
  const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, text, parse_mode: "HTML", disable_web_page_preview: true }),
  });
  if (!res.ok) throw new Error(`Telegram rejected the alert (${res.status}): ${await res.text()}`);
}

/** Tells the owner once, when the giveaway pool is used up, that the 2X rate must be switched off. */
export async function notifyIfPoolExhausted(pool: PromoPoolState) {
  if (!pool.exhausted || !promoIsLive() || sentInThisInstance) return;
  const chatId = process.env.TELEGRAM_PROMO_ALERT_CHAT_ID || DEFAULT_ALERT_CHAT_ID;

  const claim = await claimAlert();
  if (claim === "taken") {
    sentInThisInstance = true;
    return;
  }
  sentInThisInstance = true;

  const text = [
    "🚨 <b>2X $RICO GIVEAWAY: POOL REACHED</b>",
    "",
    `The ${pool.pool.toLocaleString("en-US")} $RICO giveaway pool is used up (${Math.round(pool.used).toLocaleString("en-US")} accrued since launch).`,
    "",
    "⚠️ Turn the 2X rate off now: call <code>setRicoRate</code> on the farming vault.",
    `🏦 Vault: <code>${FRANCHISE_FARMING_VAULT_ADDRESS}</code>`,
    "The dashboard banner has already switched to the ended state.",
  ].join("\n");

  try {
    await sendTelegram(chatId, text);
  } catch (error) {
    // Let the next check try again.
    sentInThisInstance = false;
    if (claim === "claimed") await releaseAlert();
    console.error("Failed to send the promo pool alert:", error);
  }
}

/** Reads the pool and sends the alert if it is full. Never throws. */
export async function checkPromoPool() {
  try {
    await notifyIfPoolExhausted(await readPromoPool());
  } catch (error) {
    console.error("Promo pool check failed:", error);
  }
}
