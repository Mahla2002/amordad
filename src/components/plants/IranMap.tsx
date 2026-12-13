import outline from "@/data/iran-outline.json";
import { zones } from "@/lib/data";
import type { Lang } from "@/i18n/locales";
import type { ZoneId } from "@/lib/types";

const BOUNDS = { minLon: 43.8, maxLon: 63.6, minLat: 24.8, maxLat: 40.0 };
const W = 600;
const KX = Math.cos((32 * Math.PI) / 180);
const H = Math.round((W * (BOUNDS.maxLat - BOUNDS.minLat)) / ((BOUNDS.maxLon - BOUNDS.minLon) * KX));

const project = (lon: number, lat: number): [number, number] => [
  ((lon - BOUNDS.minLon) / (BOUNDS.maxLon - BOUNDS.minLon)) * W,
  ((BOUNDS.maxLat - lat) / (BOUNDS.maxLat - BOUNDS.minLat)) * H,
];

const outlinePath = (outline.geometry.coordinates as number[][][][])
  .map((poly) =>
    poly
      .map((ring) => "M" + ring.map(([lon, lat]) => project(lon, lat).map((v) => v.toFixed(1)).join(",")).join("L") + "Z")
      .join(""),
  )
  .join("");

/** A light map of Iran with reference cities coloured by climate zone. */
export function IranMap({
  lang,
  highlight,
  className = "",
}: {
  lang: Lang;
  highlight?: ZoneId;
  className?: string;
}) {
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={className} role="img" aria-label={lang === "fa" ? "نقشهٔ ایران" : "Map of Iran"}>
      <path d={outlinePath} fill="#f3ecdf" stroke="#1e4a2f" strokeWidth="1.5" strokeLinejoin="round" />
      {zones.map((z) =>
        z.cities.map((c) => {
          const [x, y] = project(c.lon, c.lat);
          const dim = highlight && highlight !== z.id;
          return (
            <g key={`${z.id}-${c.name.en}`} opacity={dim ? 0.25 : 1}>
              <circle cx={x} cy={y} r={highlight === z.id ? 7 : 5.5} fill={z.color} stroke="#faf7f0" strokeWidth="1.5">
                <title>{`${c.name[lang]} · ${z.short[lang]}`}</title>
              </circle>
              {highlight === z.id && (
                <text x={x} y={y - 10} textAnchor="middle" fontSize="11" fill="#143322">
                  {c.name[lang]}
                </text>
              )}
            </g>
          );
        }),
      )}
    </svg>
  );
}
