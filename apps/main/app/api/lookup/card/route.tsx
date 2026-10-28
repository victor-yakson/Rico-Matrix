import { NextRequest } from "next/server";
import { ImageResponse } from "next/og";
import { isAddress, getAddress, formatUnits } from "viem";
import { readAccount, serverLegacyPartners, serverLegacyRicoWei, type AccountData } from "../../../../lib/lookup";

export const dynamic = "force-dynamic";

// Shareable "trading card" PNG of an account's royalty stats, for marketing and link previews.
const W = 750;
const H = 1050;

// Brand palette (packages/theme/theme.css): champagne gold, accent gold, bronze, ivory on near-black.
const BRAND = {
  bg: "#05070d",
  bgSoft: "#0b0d12",
  bgElevated: "#131720",
  ivory: "#f6ecd4",
  muted: "#d2c2a1",
  soft: "#9b8760",
  border: "rgba(246,229,185,0.12)",
};

// Every tier stays in the brand's gold family; rarer tiers get a brighter, richer foil.
type Tier = { name: string; stars: number; foil: string; accent: string; glow: string };
const TIERS: Tier[] = [
  {
    name: "LEGENDARY",
    stars: 4,
    foil: "linear-gradient(135deg, #ffe2a1 0%, #d6a13c 22%, #f6ecd4 42%, #a66b22 62%, #f1d285 80%, #b88137 100%)",
    accent: "#f1d285",
    glow: "rgba(241,210,133,0.22)",
  },
  {
    name: "EPIC",
    stars: 3,
    foil: "linear-gradient(135deg, #f1d285 0%, #b88137 25%, #ffe2a1 45%, #a66b22 65%, #d6a13c 85%, #8a5a1c 100%)",
    accent: "#e6bd62",
    glow: "rgba(214,161,60,0.22)",
  },
  {
    name: "RARE",
    stars: 2,
    foil: "linear-gradient(135deg, #d6a13c 0%, #8a5a1c 25%, #e2b56a 45%, #6e4716 65%, #b88137 85%, #5c3b12 100%)",
    accent: "#d6a13c",
    glow: "rgba(184,129,55,0.22)",
  },
  {
    name: "COMMON",
    stars: 1,
    foil: "linear-gradient(135deg, #d2c2a1 0%, #7a6a4c 25%, #e8dcc0 45%, #5e5139 65%, #b5a47f 85%, #4a4030 100%)",
    accent: "#d2c2a1",
    glow: "rgba(210,194,161,0.16)",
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
    { name: "Cormorant", family: "Cormorant Garamond", weight: 700 as const },
    { name: "DM Sans", family: "DM Sans", weight: 500 as const },
    { name: "DM Sans", family: "DM Sans", weight: 700 as const },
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
        background: `linear-gradient(180deg, ${BRAND.bgElevated}, ${BRAND.bgSoft})`,
        border: `1px solid ${BRAND.border}`,
      }}
    >
      <div style={{ fontSize: 15, letterSpacing: 2.5, color: BRAND.soft, fontWeight: 500 }}>{label}</div>
      <div style={{ marginTop: 4, fontSize: 34, fontWeight: 700, color: accent }}>{value}</div>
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
    <div style={{ display: "flex", width: W, height: H, padding: 18, borderRadius: 44, background: tier.foil, fontFamily: "DM Sans" }}>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          flex: 1,
          borderRadius: 30,
          padding: 28,
          background: `radial-gradient(circle at 50% 0%, ${BRAND.bgElevated} 0%, ${BRAND.bgSoft} 45%, ${BRAND.bg} 100%)`,
          border: "2px solid rgba(5,7,13,0.6)",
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
              fontWeight: 700,
              letterSpacing: 3,
            }}
          >
            {Array.from({ length: tier.stars }, (_, i) => (
              <svg key={i} width="16" height="16" viewBox="0 0 24 24" style={{ marginRight: 3 }}>
                <path fill={tier.accent} d="M12 2l2.9 6.6 7.1.6-5.4 4.7 1.6 7L12 17.3 5.8 20.9l1.6-7L2 9.2l7.1-.6z" />
              </svg>
            ))}
            <div style={{ marginLeft: 8 }}>{tier.name}</div>
          </div>
          <div style={{ fontSize: 20, fontWeight: 700, color: BRAND.muted, letterSpacing: 2 }}>{`No. ${serial}`}</div>
        </div>

        {/* Title */}
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", marginTop: 16 }}>
          <div style={{ fontFamily: "Cormorant", fontSize: 50, color: tier.accent, letterSpacing: 4 }}>ROYALTY HOLDER</div>
          <div style={{ marginTop: 2, fontSize: 20, color: BRAND.soft, letterSpacing: 3 }}>{short}</div>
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
            alignItems: "center",
            justifyContent: "center",
            border: `3px solid ${tier.accent}`,
            boxShadow: `0 0 40px ${tier.glow}`,
            background: `radial-gradient(circle at 50% 42%, ${tier.glow} 0%, ${BRAND.bgElevated} 45%, ${BRAND.bg} 100%)`,
          }}
        >
          {/* Fine gold rules behind the logo */}
          <div
            style={{
              display: "flex",
              position: "absolute",
              inset: 0,
              backgroundImage: "repeating-linear-gradient(135deg, rgba(241,210,133,0.05) 0px, rgba(241,210,133,0.05) 1px, rgba(0,0,0,0) 1px, rgba(0,0,0,0) 22px)",
            }}
          />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`${origin}/card/logo-large.png`} width={400} height={400} style={{ marginTop: -24 }} alt="" />
          <div
            style={{
              display: "flex",
              position: "absolute",
              inset: 0,
              background: "linear-gradient(180deg, rgba(5,7,13,0) 62%, rgba(5,7,13,0.9) 100%)",
            }}
          />
          <div
            style={{
              display: "flex",
              position: "absolute",
              left: 20,
              bottom: 16,
              fontSize: 22,
              fontWeight: 700,
              color: BRAND.ivory,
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
              color: BRAND.ivory,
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
            background: `linear-gradient(90deg, ${tier.glow}, rgba(19,23,32,0.6))`,
            border: `1.5px solid ${tier.accent}55`,
          }}
        >
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ fontSize: 16, letterSpacing: 3, color: BRAND.muted, fontWeight: 500 }}>👑 ROYALTY CLAIMED</div>
            <div style={{ fontSize: 66, fontWeight: 700, color: tier.accent, lineHeight: 1.05 }}>{usd(a.royaltyClaimedUSD)}</div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end" }}>
            <div style={{ fontSize: 15, letterSpacing: 2.5, color: BRAND.soft }}>POOL SHARE</div>
            <div style={{ fontSize: 30, fontWeight: 700, color: BRAND.ivory }}>{`${(a.royaltyShareBps / 100).toFixed(2)}%`}</div>
            <div style={{ marginTop: 6, fontSize: 15, letterSpacing: 2.5, color: BRAND.soft }}>AVAILABLE</div>
            <div style={{ fontSize: 26, fontWeight: 700, color: BRAND.ivory }}>{usd(a.royaltyAvailableUSD)}</div>
          </div>
        </div>

        {/* Stat grid */}
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: 12, marginTop: 16 }}>
          <Stat label="TOTAL EARNED" value={usd(earned)} accent={BRAND.ivory} />
          <Stat label="PARTNERS" value={String(partners)} accent={BRAND.ivory} />
          <Stat label="CYCLES" value={String(a.track1Cycles + a.track2Cycles)} accent={BRAND.ivory} />
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 12, marginTop: 12 }}>
          <Stat label="RICO EARNED" value={count(rico)} accent={BRAND.ivory} />
          <Stat label="TEAM SIZE" value={String(a.teamSize ?? 0)} accent={BRAND.ivory} />
          <Stat label="DIRECT LEGS" value={String(a.directLegs ?? 0)} accent={BRAND.ivory} />
        </div>

        {/* Footer */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: "auto", paddingTop: 12 }}>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ fontFamily: "Cormorant", fontSize: 22, color: tier.accent, letterSpacing: 2 }}>RICOMATRIX</div>
            <div style={{ fontSize: 15, color: BRAND.soft, letterSpacing: 2 }}>OWN · RESELL · EARN — ricomatrix.com</div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end" }}>
            <div style={{ fontSize: 15, color: BRAND.soft, letterSpacing: 2 }}>SERIES v2.2</div>
            <div style={{ fontSize: 18, fontWeight: 700, color: BRAND.ivory, letterSpacing: 1 }}>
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
