import { NextRequest } from "next/server";
import { ImageResponse } from "next/og";
import { isAddress, getAddress, formatUnits } from "viem";
import { readAccount, serverLegacyPartners, serverLegacyRicoWei, type AccountData } from "../../../../lib/lookup";

export const dynamic = "force-dynamic";

// Shareable "trading card" PNG of an account's royalty stats, for marketing and link previews.
const W = 750;
const H = 1050;

type Tier = { name: string; stars: number; foil: string; accent: string; glow: string };
const TIERS: Tier[] = [
  {
    name: "LEGENDARY",
    stars: 4,
    foil: "linear-gradient(135deg, #fff7c2 0%, #d4a017 22%, #fff3b0 42%, #a8740c 62%, #ffe58a 80%, #b8860b 100%)",
    accent: "#facc15",
    glow: "rgba(250,204,21,0.35)",
  },
  {
    name: "EPIC",
    stars: 3,
    foil: "linear-gradient(135deg, #f5d0fe 0%, #a855f7 25%, #fae8ff 45%, #7e22ce 65%, #e9d5ff 85%, #9333ea 100%)",
    accent: "#d8b4fe",
    glow: "rgba(168,85,247,0.35)",
  },
  {
    name: "RARE",
    stars: 2,
    foil: "linear-gradient(135deg, #e0f2fe 0%, #38bdf8 25%, #f0f9ff 45%, #0369a1 65%, #bae6fd 85%, #0284c7 100%)",
    accent: "#7dd3fc",
    glow: "rgba(56,189,248,0.35)",
  },
  {
    name: "COMMON",
    stars: 1,
    foil: "linear-gradient(135deg, #f8fafc 0%, #94a3b8 25%, #f1f5f9 45%, #475569 65%, #e2e8f0 85%, #64748b 100%)",
    accent: "#e2e8f0",
    glow: "rgba(148,163,184,0.3)",
  },
];

const tierFor = (packages: number) => (packages >= 24 ? TIERS[0] : packages >= 16 ? TIERS[1] : packages >= 8 ? TIERS[2] : TIERS[3]);

const usd = (wei: string | bigint) => {
  const n = Number(formatUnits(BigInt(String(wei || "0")), 18));
  return n >= 1000
    ? `$${n.toLocaleString("en-US", { maximumFractionDigits: 0 })}`
    : `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};
const count = (wei: bigint) => {
  const n = Number(formatUnits(wei, 18));
  return n >= 1_000_000 ? `${(n / 1_000_000).toFixed(2)}M` : n.toLocaleString("en-US", { maximumFractionDigits: 0 });
};

// Google Fonts serves TTF to clients without a browser user agent, which is what satori needs.
const fontCache = new Map<string, Promise<ArrayBuffer | null>>();
function googleFont(family: string, weight: number) {
  const key = `${family}:${weight}`;
  if (!fontCache.has(key)) {
    fontCache.set(
      key,
      (async () => {
        try {
          const css = await (await fetch(`https://fonts.googleapis.com/css2?family=${family.replace(/ /g, "+")}:wght@${weight}`)).text();
          const url = css.match(/src: url\((.+?)\) format\('(opentype|truetype)'\)/)?.[1];
          return url ? await (await fetch(url)).arrayBuffer() : null;
        } catch {
          return null;
        }
      })(),
    );
  }
  return fontCache.get(key)!;
}

async function loadFonts() {
  const specs = [
    { name: "Cinzel", family: "Cinzel", weight: 700 as const },
    { name: "Inter", family: "Inter", weight: 500 as const },
    { name: "Inter", family: "Inter", weight: 800 as const },
  ];
  const data = await Promise.all(specs.map((s) => googleFont(s.family, s.weight)));
  return specs.flatMap((s, i) => (data[i] ? [{ name: s.name, data: data[i]!, weight: s.weight, style: "normal" as const }] : []));
}

function Stat({ label, value, accent }: { label: string; value: string; accent: string }) {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        width: 200,
        padding: "14px 16px",
        borderRadius: 16,
        background: "linear-gradient(180deg, rgba(255,255,255,0.06), rgba(255,255,255,0.02))",
        border: "1px solid rgba(255,255,255,0.10)",
      }}
    >
      <div style={{ fontSize: 15, letterSpacing: 2.5, color: "#94a3b8", fontWeight: 500 }}>{label}</div>
      <div style={{ marginTop: 4, fontSize: 34, fontWeight: 800, color: accent }}>{value}</div>
    </div>
  );
}

function Card({ a, origin }: { a: AccountData; origin: string }) {
  const packages = a.track1Unlocked + a.track2Unlocked;
  const tier = tierFor(packages);
  const partners = a.partnersOnChain + serverLegacyPartners(a.address);
  const rico = BigInt(a.ricoTotal) + serverLegacyRicoWei(a.address);
  const earned = BigInt(a.track1EarnedUSD) + BigInt(a.track2EarnedUSD);
  const short = `${a.address.slice(0, 6)}…${a.address.slice(-4)}`;
  const serial = String(a.licenseId).padStart(4, "0");

  return (
    <div style={{ display: "flex", width: W, height: H, padding: 18, borderRadius: 44, background: tier.foil, fontFamily: "Inter" }}>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          flex: 1,
          borderRadius: 30,
          padding: 28,
          background: "radial-gradient(circle at 50% 0%, #1c2236 0%, #0a0d17 45%, #040509 100%)",
          border: "2px solid rgba(0,0,0,0.55)",
        }}
      >
        {/* Header */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              padding: "6px 16px",
              borderRadius: 999,
              background: tier.glow,
              border: `1.5px solid ${tier.accent}`,
              color: tier.accent,
              fontSize: 18,
              fontWeight: 800,
              letterSpacing: 3,
            }}
          >
            {`${"★".repeat(tier.stars)}  ${tier.name}`}
          </div>
          <div style={{ fontSize: 20, fontWeight: 800, color: "#cbd5e1", letterSpacing: 2 }}>{`No. ${serial}`}</div>
        </div>

        {/* Title */}
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", marginTop: 16 }}>
          <div style={{ fontFamily: "Cinzel", fontSize: 50, color: tier.accent, letterSpacing: 4 }}>ROYALTY HOLDER</div>
          <div style={{ marginTop: 2, fontSize: 20, color: "#94a3b8", letterSpacing: 3 }}>{short}</div>
        </div>

        {/* Art window */}
        <div
          style={{
            display: "flex",
            position: "relative",
            marginTop: 18,
            height: 330,
            borderRadius: 22,
            overflow: "hidden",
            border: `3px solid ${tier.accent}`,
            boxShadow: `0 0 40px ${tier.glow}`,
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`${origin}/card/rico-coin.jpg`} width={638} height={330} style={{ objectFit: "cover", width: "100%", height: "100%" }} alt="" />
          <div
            style={{
              display: "flex",
              position: "absolute",
              inset: 0,
              background: "linear-gradient(180deg, rgba(0,0,0,0) 55%, rgba(0,0,0,0.85) 100%)",
            }}
          />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`${origin}/card/logo.png`} width={96} height={96} style={{ position: "absolute", top: 6, right: 12 }} alt="" />
          <div
            style={{
              display: "flex",
              position: "absolute",
              left: 20,
              bottom: 16,
              fontSize: 22,
              fontWeight: 800,
              color: "#f8fafc",
              letterSpacing: 3,
            }}
          >
            {`LICENSE #${a.licenseId}`}
          </div>
          <div
            style={{
              display: "flex",
              position: "absolute",
              right: 20,
              bottom: 16,
              fontSize: 20,
              fontWeight: 500,
              color: "#e2e8f0",
              letterSpacing: 2,
            }}
          >
            {`PACKAGES ${packages}/24`}
          </div>
        </div>

        {/* Hero royalty stat */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            marginTop: 20,
            padding: "16px 22px",
            borderRadius: 20,
            background: `linear-gradient(90deg, ${tier.glow}, rgba(255,255,255,0.02))`,
            border: `1.5px solid ${tier.accent}55`,
          }}
        >
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ fontSize: 16, letterSpacing: 3, color: "#cbd5e1", fontWeight: 500 }}>👑 ROYALTY CLAIMED</div>
            <div style={{ fontSize: 66, fontWeight: 800, color: tier.accent, lineHeight: 1.05 }}>{usd(a.royaltyClaimedUSD)}</div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end" }}>
            <div style={{ fontSize: 15, letterSpacing: 2.5, color: "#94a3b8" }}>POOL SHARE</div>
            <div style={{ fontSize: 30, fontWeight: 800, color: "#f8fafc" }}>{`${(a.royaltyShareBps / 100).toFixed(2)}%`}</div>
            <div style={{ marginTop: 6, fontSize: 15, letterSpacing: 2.5, color: "#94a3b8" }}>AVAILABLE</div>
            <div style={{ fontSize: 26, fontWeight: 800, color: "#f8fafc" }}>{usd(a.royaltyAvailableUSD)}</div>
          </div>
        </div>

        {/* Stat grid */}
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: 12, marginTop: 16 }}>
          <Stat label="TOTAL EARNED" value={usd(earned)} accent="#f8fafc" />
          <Stat label="PARTNERS" value={String(partners)} accent="#f8fafc" />
          <Stat label="CYCLES" value={String(a.track1Cycles + a.track2Cycles)} accent="#f8fafc" />
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 12, marginTop: 12 }}>
          <Stat label="RICO EARNED" value={count(rico)} accent="#f8fafc" />
          <Stat label="TEAM SIZE" value={String(a.teamSize ?? 0)} accent="#f8fafc" />
          <Stat label="DIRECT LEGS" value={String(a.directLegs ?? 0)} accent="#f8fafc" />
        </div>

        {/* Footer */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: "auto", paddingTop: 12 }}>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ fontFamily: "Cinzel", fontSize: 22, color: tier.accent, letterSpacing: 2 }}>RICOMATRIX</div>
            <div style={{ fontSize: 15, color: "#94a3b8", letterSpacing: 2 }}>OWN · RESELL · EARN — ricomatrix.com</div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end" }}>
            <div style={{ fontSize: 15, color: "#94a3b8", letterSpacing: 2 }}>SERIES v2.2</div>
            <div style={{ fontSize: 18, fontWeight: 800, color: "#e2e8f0", letterSpacing: 1 }}>
              {`${a.licenseId.toLocaleString("en-US")} / ${a.totalLicenses.toLocaleString("en-US")}`}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export async function GET(req: NextRequest) {
  const raw = req.nextUrl.searchParams.get("address")?.trim() ?? "";
  if (!isAddress(raw)) return new Response("Invalid address", { status: 400 });

  try {
    const [account, fonts] = await Promise.all([readAccount(getAddress(raw)), loadFonts()]);
    if (!account) return new Response("No license for this address", { status: 404 });
    return new ImageResponse(<Card a={account} origin={req.nextUrl.origin} />, {
      width: W,
      height: H,
      fonts,
      headers: { "Cache-Control": "public, max-age=120, s-maxage=300, stale-while-revalidate=600" },
    });
  } catch {
    return new Response("Could not read the chain right now", { status: 502 });
  }
}
