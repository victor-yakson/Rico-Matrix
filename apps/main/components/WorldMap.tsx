"use client";

import { flagEmoji } from "@/lib/flag";
import { useMemo, useState } from "react";
import { geoCentroid } from "d3-geo";
import {
  ComposableMap,
  Geographies,
  Geography,
  Marker,
} from "react-simple-maps";

const geoUrl = "https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json";

// world-atlas identifies countries by ISO 3166 numeric id (properties only carry a name), while
// visitor stats use ISO alpha-2 codes. Numeric -> alpha-2 for every country in countries-110m.
const NUMERIC_TO_ISO2: Record<string, string> = Object.fromEntries(
  (
    "004:AF 008:AL 010:AQ 012:DZ 024:AO 031:AZ 032:AR 036:AU 040:AT 044:BS 050:BD 051:AM 056:BE " +
    "064:BT 068:BO 070:BA 072:BW 076:BR 084:BZ 090:SB 096:BN 100:BG 104:MM 108:BI 112:BY 116:KH " +
    "120:CM 124:CA 140:CF 144:LK 148:TD 152:CL 156:CN 158:TW 170:CO 178:CG 180:CD 188:CR 191:HR " +
    "192:CU 196:CY 203:CZ 204:BJ 208:DK 214:DO 218:EC 222:SV 226:GQ 231:ET 232:ER 233:EE 238:FK " +
    "242:FJ 246:FI 250:FR 260:TF 262:DJ 266:GA 268:GE 270:GM 275:PS 276:DE 288:GH 300:GR 304:GL " +
    "320:GT 324:GN 328:GY 332:HT 340:HN 348:HU 352:IS 356:IN 360:ID 364:IR 368:IQ 372:IE 376:IL " +
    "380:IT 384:CI 388:JM 392:JP 398:KZ 400:JO 404:KE 408:KP 410:KR 414:KW 417:KG 418:LA 422:LB " +
    "426:LS 428:LV 430:LR 434:LY 440:LT 442:LU 450:MG 454:MW 458:MY 466:ML 478:MR 484:MX 496:MN " +
    "498:MD 499:ME 504:MA 508:MZ 512:OM 516:NA 524:NP 528:NL 540:NC 548:VU 554:NZ 558:NI 562:NE " +
    "566:NG 578:NO 586:PK 591:PA 598:PG 600:PY 604:PE 608:PH 616:PL 620:PT 624:GW 626:TL 630:PR " +
    "634:QA 642:RO 643:RU 646:RW 682:SA 686:SN 688:RS 694:SL 703:SK 704:VN 705:SI 706:SO 710:ZA " +
    "716:ZW 724:ES 728:SS 729:SD 732:EH 740:SR 748:SZ 752:SE 756:CH 760:SY 762:TJ 764:TH 768:TG " +
    "780:TT 784:AE 788:TN 792:TR 795:TM 800:UG 804:UA 807:MK 818:EG 826:GB 834:TZ 840:US 854:BF " +
    "858:UY 860:UZ 862:VE 887:YE 894:ZM"
  )
    .split(" ")
    .map((pair) => pair.split(":") as [string, string]),
);
const NAME_TO_ISO2: Record<string, string> = { Kosovo: "XK" };

export type WorldMapCountryStat = {
  country_code: string;
  country_name: string;
  unique_visitors: number;
};

type WorldMapProps = {
  data: WorldMapCountryStat[];
};

const getFill = (value: number, max: number) => {
  if (!max || value <= 0) return "rgba(255, 255, 255, 0.08)";
  const intensity = Math.min(0.92, 0.18 + (value / max) * 0.74);
  return `rgba(241, 210, 133, ${intensity})`;
};

export default function WorldMap({ data }: WorldMapProps) {
  const [hover, setHover] = useState<WorldMapCountryStat | null>(null);
  const [hoverPos, setHoverPos] = useState<{ x: number; y: number } | null>(
    null
  );

  const countryMap = useMemo(() => {
    const map = new Map<string, WorldMapCountryStat>();
    for (const row of data) {
      if (row.country_code) {
        map.set(row.country_code.toUpperCase(), row);
      }
    }
    return map;
  }, [data]);

  const maxValue = useMemo(
    () => Math.max(0, ...data.map((entry) => entry.unique_visitors || 0)),
    [data]
  );

  const gradientStops = useMemo(
    () => [
      "rgba(241, 210, 133, 0.15)",
      "rgba(241, 210, 133, 0.35)",
      "rgba(241, 210, 133, 0.6)",
      "rgba(241, 210, 133, 0.85)",
    ],
    []
  );

  return (
    <div className="map-frame">
      <ComposableMap
        projection="geoMercator"
        projectionConfig={{ scale: 120 }}
        style={{ width: "100%", height: "auto" }}
      >
        <Geographies geography={geoUrl}>
          {({ geographies }) => (
            <>
              {geographies.map((geo) => {
                const countryCode = (
                  NUMERIC_TO_ISO2[String(geo.id)] ||
                  NAME_TO_ISO2[geo.properties.name] ||
                  geo.properties.ISO_A2 ||
                  geo.properties.ISO_A2_EH ||
                  geo.properties["iso-a2"] ||
                  geo.properties.cca2 ||
                  geo.properties["country-code"] ||
                  geo.properties.id ||
                  ""
                ).toString().toUpperCase();

                const countryData = countryCode
                  ? countryMap.get(countryCode)
                  : null;

                return (
                  <Geography
                    key={geo.rsmKey}
                    geography={geo}
                    fill={getFill(countryData?.unique_visitors || 0, maxValue)}
                    stroke="rgba(0,0,0,0.5)"
                    strokeWidth={0.4}
                    style={{
                      default: { outline: "none" },
                      hover: {
                        fill: "rgba(241, 210, 133, 0.95)",
                        outline: "none",
                      },
                      pressed: { outline: "none" },
                    }}
                    onMouseEnter={(event) => {
                      if (!countryData) return;
                      const rect = (
                        event.target as SVGPathElement
                      ).getBoundingClientRect();
                      setHover(countryData);
                      setHoverPos({
                        x: rect.left + rect.width / 2,
                        y: rect.top,
                      });
                    }}
                    onMouseLeave={() => {
                      setHover(null);
                      setHoverPos(null);
                    }}
                  />
                );
              })}

              {geographies.map((geo) => {
                const countryCode = (
                  NUMERIC_TO_ISO2[String(geo.id)] ||
                  NAME_TO_ISO2[geo.properties.name] ||
                  geo.properties.ISO_A2 ||
                  geo.properties.ISO_A2_EH ||
                  geo.properties["iso-a2"] ||
                  geo.properties.cca2 ||
                  geo.properties["country-code"] ||
                  geo.properties.id ||
                  ""
                ).toString().toUpperCase();

                const countryData = countryCode
                  ? countryMap.get(countryCode)
                  : null;

                if (!countryData || countryData.unique_visitors <= 0) return null;

                const [x, y] = geoCentroid(geo);

                return (
                  <Marker key={`${geo.rsmKey}-count`} coordinates={[x, y]}>
                    <circle
                      r={9}
                      fill="rgba(0, 212, 255, 0.12)"
                      stroke="rgba(0, 212, 255, 0.55)"
                      strokeWidth={0.8}
                    >
                      <animate
                        attributeName="r"
                        values="6;11;6"
                        dur="2.6s"
                        repeatCount="indefinite"
                      />
                      <animate
                        attributeName="opacity"
                        values="0.7;0.1;0.7"
                        dur="2.6s"
                        repeatCount="indefinite"
                      />
                    </circle>
                    <circle r={3.5} fill="#f1d285" stroke="#000" strokeWidth={0.6} />
                    <text textAnchor="middle" y={-8} className="map-count">
                      {countryData.unique_visitors}
                    </text>
                  </Marker>
                );
              })}
            </>
          )}
        </Geographies>
      </ComposableMap>

      <div className="map-legend">
        {gradientStops.map((stop, index) => (
          <span
            key={index}
            className="map-legend-dot"
            style={{ background: stop }}
          />
        ))}
        <span className="map-legend-text">Low</span>
        <span className="map-legend-text">High</span>
      </div>

      {hover && hoverPos ? (
        <div
          className="map-tooltip"
          style={{ left: hoverPos.x, top: hoverPos.y }}
        >
          <div className="map-tooltip-title">{flagEmoji(hover.country_code)} {hover.country_name}</div>
          <div className="map-tooltip-meta">
            Users: {hover.unique_visitors.toLocaleString()}
          </div>
          <div className="map-tooltip-meta">Country: {hover.country_code}</div>
        </div>
      ) : null}
    </div>
  );
}
