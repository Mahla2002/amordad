"use client";

import { getLabels } from "@/i18n/labels";
import { formatNumber, type Lang } from "@/i18n/locales";
import { getPlan } from "@/i18n/plan";
import { irrigationMethods } from "@/lib/data";
import { monthlyDemand } from "@/lib/plan";
import { waterKnown } from "@/lib/recommend";
import type { Blueprint, SiteAssessment, Species, WaterNeed } from "@/lib/types";
import { emitterDesign, pumpHoursPerWeek, turnTankM3, waterBalance } from "@/lib/water";

const ZONES: WaterNeed[] = ["very_low", "low", "medium", "high"];

export function IrrigationDesign({
  lang,
  site,
  species,
  blueprint,
  colorFor,
}: {
  lang: Lang;
  site: SiteAssessment;
  species: Species[];
  blueprint: Blueprint;
  colorFor: (id: string) => string;
}) {
  const t = getPlan(lang);
  const L = getLabels(lang);
  const n = (x: number, d = 0) => formatNumber(x, lang, d);
  const known = waterKnown(site);
  const sources = site.answers.water?.sources ?? [];
  const demand = monthlyDemand(site, species, blueprint.counts);
  const balance = waterBalance(demand, sources, site.climate);
  const peak = balance.reduce((a, b) => (b.demandM3 > a.demandM3 ? b : a), balance[0]);
  const peakWater = blueprint.watering[peak.month - 1];
  const wells = sources.filter((s) => s.type === "well");
  const network = sources.find((s) => s.type === "network");
  const hasRain = sources.some((s) => s.type === "rainwater");
  const anyDeficit = balance.some((b) => b.deficitM3 > 0.05);

  const notes: string[] = [];
  if (wells.length && peak.demandM3 > 0) {
    const flow = wells.reduce((a, w) => a + (w.flowLps ?? 0), 0);
    const have = wells.reduce((a, w) => a + (w.hoursPerWeek ?? 0), 0) / wells.length;
    notes.push(
      t.pumpHours
        .replace("{month}", L.monthsLong[peak.month - 1])
        .replace("{h}", n(pumpHoursPerWeek(peak.demandM3, flow, peak.month), 1))
        .replace("{have}", n(have, 1)),
    );
  }
  if (network?.daysBetweenTurns && peak.demandM3 > 0)
    notes.push(
      t.turnTank
        .replace("{d}", n(network.daysBetweenTurns))
        .replace("{v}", n(Math.ceil(turnTankM3(peak.demandM3, network.daysBetweenTurns, peak.month))))
        .replace("{month}", L.monthsLong[peak.month - 1]),
    );
  if (hasRain && anyDeficit) notes.push(t.rainTank);

  const max = Math.max(1, ...balance.map((b) => Math.max(b.demandM3, b.supplyM3 + b.fromTankM3)));
  const W = 600;
  const H = 190;
  const P = { l: 36, r: 8, t: 10, b: 24 };
  const bw = (W - P.l - P.r) / 12;
  const y = (v: number) => H - P.b - (v / max) * (H - P.t - P.b);

  return (
    <div className="mt-10">
      <h3 className="font-display text-2xl font-bold text-forest">{t.designTitle}</h3>
      <p className="mt-1 text-sm text-ink/65">{t.designHelp}</p>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <div className="rounded-2xl bg-paper p-5 ring-1 ring-forest/10">
          <h4 className="font-semibold text-forest">{t.hydrozones}</h4>
          <p className="mt-0.5 text-xs text-ink/55">{t.hydrozoneNote}</p>
          <div className="mt-3 flex flex-col gap-2">
            {ZONES.map((z) => {
              const list = species.filter((s) => s.waterNeed === z && (blueprint.counts[s.id] ?? 0) > 0);
              if (!list.length) return null;
              return (
                <div key={z} className="rounded-xl bg-sand/60 p-3">
                  <div className="text-xs font-medium text-forest">{t.zoneNames[z]}</div>
                  <div className="mt-1 flex flex-wrap gap-1.5 text-xs">
                    {list.map((s) => (
                      <span key={s.id} className="flex items-center gap-1 rounded-full bg-paper px-2 py-0.5">
                        <span className="h-2 w-2 rounded-full" style={{ backgroundColor: colorFor(s.id) }} />
                        {s.names[lang]} × {n(blueprint.counts[s.id] ?? 0)}
                      </span>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="overflow-x-auto rounded-2xl bg-paper ring-1 ring-forest/10">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-forest/10 bg-sand/60 text-ink/65">
                <th className="p-2 text-start font-medium">{t.plant}</th>
                <th className="p-2 text-start font-medium">{t.method}</th>
                <th className="p-2 text-start font-medium">{t.emitters}</th>
                <th className="p-2 text-start font-medium">{t.perSession}</th>
                <th className="p-2 text-start font-medium">{t.minutes}</th>
              </tr>
            </thead>
            <tbody>
              {species
                .filter((s) => (blueprint.counts[s.id] ?? 0) > 0)
                .map((s) => {
                  const d = emitterDesign(s, peakWater?.litresPerPlant[s.id] ?? 0, peakWater?.intervalDays ?? null);
                  const bed = s.form === "crop" || s.form === "groundcover";
                  return (
                    <tr key={s.id} className="border-b border-forest/5">
                      <td className="p-2">
                        <span className="me-1 inline-block h-2 w-2 rounded-full" style={{ backgroundColor: colorFor(s.id) }} />
                        {s.names[lang]}
                      </td>
                      <td className="p-2">{irrigationMethods[d.method]?.name[lang]}</td>
                      <td className="p-2">{bed ? t.tape : `${n(d.emitters)} × ${n(d.emitterLph)} L/h`}</td>
                      <td className="p-2 tabular-nums">{n(d.litresPerSessionPeak)}</td>
                      <td className="p-2 tabular-nums">{n(d.minutesPeak)}</td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      </div>

      <figure className="mt-4 rounded-2xl bg-paper p-4 ring-1 ring-forest/10">
        <figcaption className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm font-medium text-forest">
          {t.balanceTitle} ({t.m3})
          <Legend color="#c1653f" label={t.demand} />
          {known && <Legend color="#5f8c7e" label={t.supply} />}
          {known && hasRain && <Legend color="#a9c3b7" label={t.fromTank} />}
          {known && anyDeficit && <Legend color="#c1653f" label={t.deficit} hatched />}
        </figcaption>
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ direction: "ltr" }} role="img" aria-label={t.balanceTitle}>
          <defs>
            <pattern id="hatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect width="5" height="5" fill="#f6e3da" />
              <line x1="0" y1="0" x2="0" y2="5" stroke="#c1653f" strokeWidth="2" />
            </pattern>
          </defs>
          {[0, 0.5, 1].map((f) => (
            <g key={f}>
              <line x1={P.l} x2={W - P.r} y1={y(max * f)} y2={y(max * f)} stroke="#1e4a2f" strokeOpacity="0.08" />
              <text x={P.l - 5} y={y(max * f) + 3} textAnchor="end" fontSize="10" fill="#1d2a22" opacity="0.55">
                {n(max * f)}
              </text>
            </g>
          ))}
          {balance.map((b, i) => {
            const x0 = P.l + i * bw;
            const w = bw * 0.36;
            return (
              <g key={b.month}>
                <rect x={x0 + bw * 0.12} y={y(b.demandM3)} width={w} height={H - P.b - y(b.demandM3)} rx="2" fill="#c1653f">
                  <title>{`${L.monthsLong[i]} · ${t.demand}: ${n(b.demandM3, 1)} ${t.m3}`}</title>
                </rect>
                {known && (
                  <>
                    <rect x={x0 + bw * 0.52} y={y(b.supplyM3)} width={w} height={H - P.b - y(b.supplyM3)} rx="2" fill="#5f8c7e">
                      <title>{`${t.supply}: ${n(b.supplyM3, 1)} ${t.m3}`}</title>
                    </rect>
                    {b.fromTankM3 > 0 && (
                      <rect
                        x={x0 + bw * 0.52}
                        y={y(b.supplyM3 + b.fromTankM3)}
                        width={w}
                        height={y(b.supplyM3) - y(b.supplyM3 + b.fromTankM3)}
                        fill="#a9c3b7"
                      >
                        <title>{`${t.fromTank}: ${n(b.fromTankM3, 1)} ${t.m3}`}</title>
                      </rect>
                    )}
                    {b.deficitM3 > 0.05 && (
                      <rect
                        x={x0 + bw * 0.52}
                        y={y(b.demandM3)}
                        width={w}
                        height={y(b.supplyM3 + b.fromTankM3) - y(b.demandM3)}
                        fill="url(#hatch)"
                        stroke="#c1653f"
                        strokeWidth="0.8"
                      >
                        <title>{`${t.deficit}: ${n(b.deficitM3, 1)} ${t.m3}`}</title>
                      </rect>
                    )}
                  </>
                )}
                <text x={x0 + bw / 2} y={H - 8} textAnchor="middle" fontSize="10" fill="#1d2a22" opacity="0.6">
                  {L.months[i]}
                </text>
              </g>
            );
          })}
        </svg>
      </figure>
      {!known && <p className="mt-3 text-sm text-ink/60">{t.noSourcesDesign}</p>}
      {notes.map((x) => (
        <p key={x} className="mt-2 rounded-xl bg-sage/10 p-3 text-sm text-forest">
          {x}
        </p>
      ))}
    </div>
  );
}

function Legend({ color, label, hatched }: { color: string; label: string; hatched?: boolean }) {
  return (
    <span className="flex items-center gap-1.5 text-xs font-normal text-ink/70">
      <span
        className="inline-block h-2.5 w-2.5 rounded-sm"
        style={hatched ? { background: `repeating-linear-gradient(45deg, ${color} 0 2px, #f6e3da 2px 4px)` } : { backgroundColor: color }}
      />
      {label}
    </span>
  );
}
