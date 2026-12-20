"use client";

import Link from "next/link";
import { useState } from "react";
import { MonthChips } from "@/components/plants/MonthChips";
import { getLabels } from "@/i18n/labels";
import { formatNumber, type Lang } from "@/i18n/locales";
import { getMyLand } from "@/i18n/myland";
import { getPlan } from "@/i18n/plan";
import { getStudio } from "@/i18n/studio";
import { PLANT_CATEGORIES, type LandAnalysis, type PlantCategory } from "@/lib/analysis";
import { plantingMonths } from "@/lib/calendar";
import { soilById, speciesById, zoneById } from "@/lib/data";
import type { SiteAssessment, Species } from "@/lib/types";

interface Props {
  lang: Lang;
  site: SiteAssessment;
  analysis: LandAnalysis;
  onDetail: (s: Species) => void;
}

export function AnalysisReport({ lang, site, analysis: a, onDetail }: Props) {
  const t = getStudio(lang);
  const tm = getMyLand(lang);
  const tp = getPlan(lang);
  const L = getLabels(lang);
  const n = (x: number, d = 0) => formatNumber(x, lang, d);
  const zone = zoneById.get(site.zone)!;
  const soilGroup = site.soil.wrbClass ? soilById.get(site.soil.wrbClass.toLowerCase()) : undefined;
  const months = (list: number[]) => (list.length ? <MonthChips months={list} lang={lang} /> : <span className="text-ink/50">{t.none}</span>);
  const fill = (s: string, v: Record<string, string | number>) => Object.entries(v).reduce((acc, [k, x]) => acc.replaceAll(`{${k}}`, String(x)), s);
  const cap = a.capacity;
  const compact = a.shape.compactness >= 0.7 ? "compact" : a.shape.compactness >= 0.45 ? "elongated" : "irregular";
  const dirs = lang === "fa" ? ["شمال–جنوب", "شمال‌شرق–جنوب‌غرب", "شرق–غرب", "شمال‌غرب–جنوب‌شرق"] : ["north–south", "northeast–southwest", "east–west", "northwest–southeast"];
  const dir = dirs[Math.round(a.shape.bearingDeg / 45) % 4];

  return (
    <section className="border-t border-forest/10 bg-paper">
      <div className="mx-auto max-w-6xl px-5 py-12">
        <StepTag n={2} label={t.steps[1]} />
        <h2 className="font-display text-3xl font-bold text-forest">{t.analysisTitle}</h2>
        <p className="mt-2 max-w-3xl text-sm text-ink/70">{t.analysisIntro}</p>
        {site.warnings.map((w) => (
          <p key={w} className="mt-3 rounded-xl bg-ochre/15 p-3 text-sm text-ink/80">
            {tm[w as "outsideIran" | "climateUnavailable" | "soilUnavailable"]}
          </p>
        ))}

        {/* Findings */}
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          {(["limit", "opportunity"] as const).map((kind) => {
            const list = a.findings.filter((f) => f.kind === kind);
            if (!list.length) return null;
            return (
              <div key={kind} className={`rounded-2xl p-5 ${kind === "limit" ? "bg-clay/8 ring-1 ring-clay/20" : "bg-forest/6 ring-1 ring-forest/15"}`}>
                <h3 className={`font-display font-semibold ${kind === "limit" ? "text-clay" : "text-forest"}`}>{kind === "limit" ? t.limits : t.opportunities}</h3>
                <ul className="mt-2 flex flex-col gap-1.5 text-sm text-ink/80">
                  {list.map((f) => (
                    <li key={f.key} className="flex gap-2">
                      <span aria-hidden>{kind === "limit" ? "▲" : "●"}</span>
                      <span>{fill(t.findings[f.key] ?? f.key, { value: f.value != null ? n(Number(f.value)) : "" })}</span>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>

        {/* Cards */}
        <div className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          <Card title={t.shapeTitle}>
            <Row k={t.area} v={`${n(a.shape.areaM2)} m²${a.shape.areaM2 >= 10000 ? ` (${n(a.shape.areaM2 / 10000, 2)} ha)` : ""}`} />
            <Row k={t.dims} v={`${n(a.shape.lengthM)} × ${n(a.shape.widthM)} m`} />
            <Row k={t.perimeter} v={`${n(a.shape.perimeterM)} m`} />
            <Row k={t.orientation} v={dir} />
            <Row k={t.compactness} v={t.compactLabels[compact]} />
            <ShapeSketch site={site} />
          </Card>

          <Card title={t.climateTitle}>
            <Link href={`/${lang}/plants/${zone.id}`} className="mb-1 flex items-center gap-2 text-sm font-semibold text-forest hover:underline">
              <span className="h-3 w-3 rounded-full" style={{ backgroundColor: zone.color }} />
              {zone.name[lang]} · <span className="font-mono">{site.koppen ?? "—"}</span>
            </Link>
            {site.elevationM != null && <Row k={t.elevation} v={`${n(site.elevationM)} m`} />}
            <Row k={t.rain} v={`${n(a.climate.annualRainMm)} mm`} />
            <Row k={t.et0} v={`${n(a.climate.annualEt0Mm)} mm`} />
            <Row k={t.aridity} v={`${t.aridityClass[a.climate.aridityClass]} (${n(a.climate.aridity, 2)})`} />
            <Row k={t.hottest} v={`${n(a.climate.hottestMaxC, 1)} °C`} />
            <Row k={t.coldest} v={`${n(a.climate.coldestMinC, 1)} °C`} />
            <Row k={t.extremes} v={`${n(a.climate.extremeMinC, 0)} … ${n(a.climate.extremeMaxC, 0)} °C`} />
          </Card>

          <Card title={t.chartTemp}>
            <ClimateChart site={site} lang={lang} />
            <div className="mt-2 flex flex-col gap-1.5 text-xs">
              <div className="flex items-center justify-between gap-2"><span className="text-ink/60">{t.growing}</span>{months(a.climate.growingMonths)}</div>
              <div className="flex items-center justify-between gap-2"><span className="text-ink/60">{t.frostMonths}</span>{months(a.climate.frostMonths)}</div>
              <div className="flex items-center justify-between gap-2"><span className="text-ink/60">{t.heatMonths}</span>{months(a.climate.heatMonths)}</div>
            </div>
          </Card>

          <Card title={t.soilTitle}>
            <Row k={t.texture} v={a.soil.texture ? t.textures[a.soil.texture] : t.unknown} />
            <Row k={t.ph} v={a.soil.ph != null ? `${n(a.soil.ph, 1)} · ${t.phClasses[a.soil.phClass!]}` : t.unknown} />
            <Row
              k={t.soilGroup}
              v={soilGroup ? soilGroup.name[lang] : (a.soil.wrb ?? t.unknown)}
              href={soilGroup ? `/${lang}/soils#${soilGroup.id}` : undefined}
            />
            <Row k={t.depth} v={`~${n(a.soil.depthCm)} cm`} />
            <Rating label={t.fertility} value={t.ratings[a.soil.fertility]} level={a.soil.fertility === "high" ? 3 : a.soil.fertility === "medium" ? 2 : 1} why={a.soil.fertilityWhy.map((w) => t.why[w] ?? w)} />
            <Rating
              label={t.drainage}
              value={t.drainages[a.soil.drainage]}
              level={a.soil.drainage === "good" ? 3 : a.soil.drainage === "moderate" ? 2 : 1}
              why={a.soil.drainageWhy.map((w) => t.why[w] ?? w)}
            />
          </Card>

          <Card title={t.sunTitle}>
            <Row k={t.latitude} v={`${n(a.sun.latitude, 2)}°`} />
            <Row k={`${t.noonSun} (${t.summerWinter})`} v={`${n(a.sun.summerNoonDeg)}° / ${n(a.sun.winterNoonDeg)}°`} />
            <Row k={`${t.dayLength} (${t.summerWinter})`} v={`${n(a.sun.summerDayH, 1)} / ${n(a.sun.winterDayH, 1)} h`} />
            <Row k={`${t.shadow6} (${t.summerWinter})`} v={`${n(a.sun.summerShadowM, 1)} / ${n(a.sun.winterShadowM, 1)} m`} />
            {a.sun.existingShadeM2 > 0 && <Row k={t.existingShade} v={`${n(a.sun.existingShadeM2)} m² (${n(a.sun.existingShadePct)}%)`} />}
            <SunDial summer={a.sun.summerNoonDeg} winter={a.sun.winterNoonDeg} />
            <p className="mt-2 text-xs leading-relaxed text-ink/65">{t.sunAdvice}</p>
          </Card>

          <Card title={t.waterTitle}>
            {a.water.known ? (
              <>
                <Row k={t.supplyYear} v={`${n(a.water.annualM3)} m³`} />
                {a.water.tankM3 > 0 && <Row k={t.tank} v={`${n(a.water.tankM3)} m³`} />}
                {a.water.tightMonth && <Row k={t.tightMonth} v={L.monthsLong[a.water.tightMonth - 1]} />}
                {a.water.rainOnly && <p className="text-xs text-ink/65">{t.rainOnlyNote}</p>}
                <SupplyChart supply={a.water.supplyM3} lang={lang} />
              </>
            ) : (
              <p className="text-sm text-ink/65">{t.waterUnknownNote}</p>
            )}
            <div className="mt-3 border-t border-forest/10 pt-2">
              <div className="mb-1 text-xs font-semibold text-forest">{t.otherTitle}</div>
              <Row k={t.wind} v={tm[`windExposure_${site.answers.windExposure}` as keyof typeof tm] as string} />
              <Row k={t.salinity} v={tm[`salinity_${site.answers.salinity}` as keyof typeof tm] as string} />
              <Row k={t.soilDepth} v={tm[`soilDepth_${site.answers.soilDepth}` as keyof typeof tm] as string} />
            </div>
          </Card>
        </div>

        {/* Capacity */}
        <div className="mt-10 rounded-3xl bg-forest p-6 text-sand md:p-8">
          <h3 className="font-display text-2xl font-bold">{t.capacityTitle}</h3>
          <p className="mt-1 max-w-3xl text-sm text-sand/75">{fill(t.capacityIntro, { canopy: n(cap.meanCanopyM2) })}</p>
          <div className="mt-6 grid gap-4 md:grid-cols-[1.2fr_2fr]">
            <div className="rounded-2xl bg-sand/10 p-5">
              <div className="text-sm text-sand/75">{t.maxSustainable}</div>
              <div className="font-display text-5xl font-bold">
                {n(cap.maxSustainable)} <span className="text-lg font-medium">{t.trees}</span>
              </div>
              <div className="mt-1 text-xs text-sand/70">
                {t.limitedBy}: {cap.maxByWater != null && cap.maxByWater < cap.maxBySpace ? t.byWater : t.bySpace}
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-lg bg-sand/10 p-2">
                  <div className="text-sand/65">{t.maxSpace}</div>
                  <div className="font-semibold">{n(cap.maxBySpace)}</div>
                </div>
                <div className="rounded-lg bg-sand/10 p-2">
                  <div className="text-sand/65">{t.maxWater}</div>
                  <div className="font-semibold">{cap.maxByWater == null ? "—" : n(cap.maxByWater)}</div>
                </div>
              </div>
            </div>
            <div className="flex flex-col gap-3">
              <CapacityGauge cap={cap} lang={lang} labels={{ min: t.minimumTarget, bal: t.balancedTarget, cool: t.coolingTarget, water: t.maxWater, space: t.maxSpace }} />
              <div className="grid gap-2 sm:grid-cols-3">
                {(
                  [
                    [t.minimumTarget, cap.minimum, t.minimumHelp],
                    [t.balancedTarget, cap.balanced, t.balancedHelp],
                    [t.coolingTarget, cap.cooling, t.coolingHelp],
                  ] as const
                ).map(([label, v, help], i) => {
                  const ok = cap.maxSustainable >= v;
                  return (
                    <div key={label} className={`rounded-xl p-3 ${i === 1 ? "bg-ochre text-ink" : "bg-sand/10"}`}>
                      <div className={`text-xs ${i === 1 ? "text-ink/70" : "text-sand/70"}`}>{label}</div>
                      <div className="font-display text-2xl font-bold">
                        {n(v)} <span className="text-xs font-medium">{t.trees}</span> {ok ? "✓" : "✕"}
                      </div>
                      <div className={`text-[11px] leading-snug ${i === 1 ? "text-ink/65" : "text-sand/65"}`}>{help}</div>
                    </div>
                  );
                })}
              </div>
              <p className="rounded-xl bg-sand/10 p-3 text-sm">{t.allows[cap.waterAllows]}</p>
            </div>
          </div>

          {cap.mixes.length > 0 && (
            <div className="mt-6 overflow-x-auto">
              <h4 className="mb-2 text-sm font-semibold">{t.mixesTitle}</h4>
              <table className="w-full min-w-[640px] text-sm">
                <thead className="text-start text-xs text-sand/65">
                  <tr>
                    {Object.values(t.mixCols).map((c) => (
                      <th key={c} className="p-2 text-start font-normal">{c}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {cap.mixes.map((m) => (
                    <tr key={m.id} className="border-t border-sand/10">
                      <td className="p-2">
                        <div className="font-semibold">{t.mixes[m.id]}</div>
                        <div className="text-[11px] text-sand/65">{m.speciesIds.map((id) => speciesById.get(id)?.names[lang]).join(lang === "fa" ? "، " : ", ")}</div>
                      </td>
                      <td className="p-2 tabular-nums">{n(m.plants)}</td>
                      <td className="p-2 tabular-nums">{n(m.coverPct)}%</td>
                      <td className="p-2 tabular-nums">{n(m.annualM3)} m³</td>
                      <td className="p-2">{L.monthsLong[m.peakMonth - 1]} · {n(m.peakM3, 1)} m³</td>
                      <td className="p-2">{m.fits == null ? "—" : m.fits ? `✓ ${t.yes}` : `✕ ${t.no}`}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <details className="mt-4">
            <summary className="cursor-pointer text-sm font-semibold">{t.perSpeciesTitle}</summary>
            <div className="mt-2 overflow-x-auto">
              <table className="w-full min-w-[600px] text-sm">
                <thead className="text-xs text-sand/65">
                  <tr>
                    {Object.values(t.perSpeciesCols).map((c) => (
                      <th key={c} className="p-2 text-start font-normal">{c}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {cap.perSpecies.map((p) => (
                    <tr key={p.speciesId} className="border-t border-sand/10">
                      <td className="p-2">{speciesById.get(p.speciesId)?.names[lang]}</td>
                      <td className="p-2 tabular-nums">{n(p.litresPerYear)}</td>
                      <td className="p-2">{L.monthsLong[p.peakMonth - 1]} · {n(p.peakLitres)} L</td>
                      <td className="p-2 tabular-nums">{p.maxByWater == null ? "—" : n(p.maxByWater)}</td>
                      <td className="p-2 tabular-nums">{n(p.forBalanced)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
          {cap.bedsM2 != null && cap.bedsM2 > 0 && <p className="mt-3 text-sm text-sand/80">{fill(t.bedsNote, { m2: n(cap.bedsM2) })}</p>}
        </div>

        <SuitablePlants lang={lang} site={site} analysis={a} onDetail={onDetail} tp={tp} />
      </div>
    </section>
  );
}

function SuitablePlants({ lang, site, analysis: a, onDetail, tp }: Props & { tp: ReturnType<typeof getPlan> }) {
  const t = getStudio(lang);
  const tm = getMyLand(lang);
  const L = getLabels(lang);
  const n = (x: number, d = 0) => formatNumber(x, lang, d);
  const [cat, setCat] = useState<PlantCategory>("tree");
  const [all, setAll] = useState(false);
  const list = a.suitable.filter((p) => p.category === cat);
  const shown = all ? list : list.slice(0, 12);
  const reasonText = (r: { key: string; value?: string | number }) =>
    (tm.reasons[r.key] ?? tp.reasons[r.key] ?? r.key).replace("{value}", r.value != null ? n(Number(r.value), 1) : "");
  return (
    <div className="mt-10">
      <h3 className="font-display text-2xl font-bold text-forest">{t.suitableTitle}</h3>
      <p className="mt-1 max-w-3xl text-sm text-ink/65">{t.suitableIntro}</p>
      <div className="mt-4 flex flex-wrap gap-2" role="tablist">
        {PLANT_CATEGORIES.map((c) => {
          const count = a.suitable.filter((p) => p.category === c).length;
          return (
            <button
              key={c}
              role="tab"
              aria-selected={cat === c}
              onClick={() => {
                setCat(c);
                setAll(false);
              }}
              className={`rounded-full px-4 py-1.5 text-sm transition ${cat === c ? "bg-forest text-sand" : "bg-sand text-forest hover:bg-forest/10"}`}
            >
              {t.categories[c]} <span className="opacity-70">({n(count)})</span>
            </button>
          );
        })}
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {shown.map(({ score, compatibility }) => {
          const s = score.species;
          return (
            <button key={s.id} onClick={() => onDetail(s)} className="flex flex-col gap-2 rounded-2xl bg-white p-4 text-start ring-1 ring-forest/10 transition hover:shadow-md">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-display font-semibold text-forest">{s.names[lang]}</div>
                  <div className="text-xs italic text-ink/55" dir="ltr">{s.scientificName}</div>
                </div>
                <div className="text-end">
                  <div className="font-display text-lg font-bold text-clay">{n(compatibility)}%</div>
                  <div className="text-[10px] text-ink/50">{t.compatibility}</div>
                </div>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-sand">
                <div className="h-full rounded-full bg-forest" style={{ width: `${compatibility}%` }} />
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-ink/65">
                <span>{t.water}: {L.waterNeed[s.waterNeed]}</span>
                <span className="flex items-center gap-1">{t.plantIn}: <MonthChips months={plantingMonths(s, site.climate)} lang={lang} /></span>
              </div>
              <ul className="flex flex-wrap gap-1">
                {score.reasons.slice(0, 4).map((r) => (
                  <li key={r.key} className="rounded-full bg-sand px-2 py-0.5 text-[10px] text-ink/75">{reasonText(r)}</li>
                ))}
              </ul>
            </button>
          );
        })}
      </div>
      {list.length > 12 && (
        <button onClick={() => setAll(!all)} className="mt-3 text-sm font-semibold text-forest underline-offset-4 hover:underline">
          {all ? t.showLess : t.showMore.replace("{n}", n(list.length))}
        </button>
      )}
      {a.unsuitable.length > 0 && (
        <details className="mt-6 text-sm">
          <summary className="cursor-pointer font-semibold text-forest">{t.unsuitableTitle.replace("{n}", n(a.unsuitable.length))}</summary>
          <ul className="mt-3 grid gap-x-6 gap-y-1 sm:grid-cols-2">
            {a.unsuitable.map(({ score }) => (
              <li key={score.species.id} className="text-ink/55">
                {score.species.names[lang]} ·{" "}
                {score.reasons
                  .filter((r) => /fail|depth|\.ph$|tooArid|habitat|season\.none|rainOnly/.test(r.key))
                  .map(reasonText)
                  .join(lang === "fa" ? "، " : ", ")}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

export function StepTag({ n, label }: { n: number; label: string }) {
  return (
    <div className="mb-2 inline-flex items-center gap-2 rounded-full bg-clay/10 px-3 py-1 text-xs font-semibold text-clay">
      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-clay text-[11px] text-paper">{n}</span>
      {label}
    </div>
  );
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5 rounded-2xl bg-white p-5 ring-1 ring-forest/10">
      <h3 className="mb-1 font-display text-lg font-semibold text-forest">{title}</h3>
      {children}
    </div>
  );
}

function Row({ k, v, href }: { k: string; v: React.ReactNode; href?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 text-sm">
      <span className="text-ink/60">{k}</span>
      {href ? (
        <Link href={href} className="text-end font-medium text-forest underline-offset-4 hover:underline">{v}</Link>
      ) : (
        <span className="text-end font-medium text-ink">{v}</span>
      )}
    </div>
  );
}

function Rating({ label, value, level, why }: { label: string; value: string; level: 1 | 2 | 3; why: string[] }) {
  return (
    <div className="mt-1 text-sm">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-ink/60">{label}</span>
        <span className="flex items-center gap-2 font-medium">
          <span className="flex gap-0.5" aria-hidden>
            {[1, 2, 3].map((i) => (
              <span key={i} className={`h-2 w-4 rounded-sm ${i <= level ? (level === 1 ? "bg-clay" : level === 2 ? "bg-ochre" : "bg-forest") : "bg-sand"}`} />
            ))}
          </span>
          {value}
        </span>
      </div>
      {why.length > 0 && <div className="text-[11px] text-ink/55">{why.join(" · ")}</div>}
    </div>
  );
}

function ShapeSketch({ site }: { site: SiteAssessment }) {
  const ring = site.boundary.geometry.coordinates[0] as [number, number][];
  const k = Math.cos((site.centroid[1] * Math.PI) / 180);
  const xs = ring.map((p) => p[0] * k);
  const ys = ring.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const s = 100 / Math.max(x1 - x0, y1 - y0, 1e-9);
  const d = ring.map((p, i) => `${i ? "L" : "M"}${((p[0] * k - x0) * s).toFixed(1)} ${((y1 - p[1]) * s).toFixed(1)}`).join("") + "Z";
  return (
    <svg viewBox="-6 -6 112 112" className="mx-auto mt-2 h-24 w-24" aria-hidden>
      <path d={d} fill="#dfe3c4" stroke="#1e4a2f" strokeWidth="2" />
      <path d="M100 -4 l4 10 h-8 z" fill="#1e4a2f" />
    </svg>
  );
}

function ClimateChart({ site, lang }: { site: SiteAssessment; lang: Lang }) {
  const t = getStudio(lang);
  const L = getLabels(lang);
  const c = site.climate;
  const tMin = Math.min(...c.map((m) => m.meanMinTempC), 0);
  const tMax = Math.max(...c.map((m) => m.meanMaxTempC), 30);
  const W = 240;
  const H = 90;
  const y = (v: number) => H - ((v - tMin) / (tMax - tMin)) * H;
  const wMax = Math.max(...c.map((m) => Math.max(m.et0Mm, m.precipitationMm)), 1);
  const bw = W / 12;
  return (
    <div dir="ltr">
      <svg viewBox={`0 0 ${W} ${H + 70}`} className="w-full">
        <line x1="0" x2={W} y1={y(0)} y2={y(0)} stroke="#c1653f" strokeDasharray="3 3" strokeWidth="0.8" />
        {c.map((m, i) => (
          <g key={m.month}>
            <rect x={i * bw + bw * 0.3} y={y(m.meanMaxTempC)} width={bw * 0.4} height={Math.max(2, y(m.meanMinTempC) - y(m.meanMaxTempC))} rx={2} fill="#d9a25a">
              <title>{`${L.monthsLong[i]}: ${formatNumber(m.meanMinTempC, lang, 1)} … ${formatNumber(m.meanMaxTempC, lang, 1)} °C`}</title>
            </rect>
            <rect x={i * bw + bw * 0.12} y={H + 60 - (m.et0Mm / wMax) * 50} width={bw * 0.36} height={(m.et0Mm / wMax) * 50} fill="#c1653f" opacity="0.55">
              <title>{`${t.et0Legend} ${L.monthsLong[i]}: ${formatNumber(m.et0Mm, lang)} mm`}</title>
            </rect>
            <rect x={i * bw + bw * 0.52} y={H + 60 - (m.precipitationMm / wMax) * 50} width={bw * 0.36} height={(m.precipitationMm / wMax) * 50} fill="#3f7f8c">
              <title>{`${t.rainLegend} ${L.monthsLong[i]}: ${formatNumber(m.precipitationMm, lang)} mm`}</title>
            </rect>
            <text x={i * bw + bw / 2} y={H + 69} fontSize="6.5" textAnchor="middle" fill="#1d2a22" opacity="0.6">{L.months[i]}</text>
          </g>
        ))}
        <text x="2" y="8" fontSize="7" fill="#1d2a22" opacity="0.6">{formatNumber(tMax, lang)}°</text>
        <text x="2" y={H - 2} fontSize="7" fill="#1d2a22" opacity="0.6">{formatNumber(tMin, lang)}°</text>
      </svg>
      <div className="mt-1 flex flex-wrap gap-3 text-[11px] text-ink/65" dir={lang === "fa" ? "rtl" : "ltr"}>
        <span className="flex items-center gap-1"><span className="h-2 w-3 rounded-sm bg-ochre" />{t.chartTemp}</span>
        <span className="flex items-center gap-1"><span className="h-2 w-3 rounded-sm bg-[#3f7f8c]" />{t.rainLegend}</span>
        <span className="flex items-center gap-1"><span className="h-2 w-3 rounded-sm bg-clay/60" />{t.et0Legend}</span>
      </div>
    </div>
  );
}

function SupplyChart({ supply, lang }: { supply: number[]; lang: Lang }) {
  const t = getStudio(lang);
  const L = getLabels(lang);
  const max = Math.max(...supply, 1);
  return (
    <div className="mt-2">
      <div className="text-[11px] text-ink/60">{t.supplyChart}</div>
      <div className="mt-1 flex h-16 items-end gap-1" dir="ltr">
        {supply.map((v, i) => (
          <div key={i} className="flex flex-1 flex-col items-center gap-0.5">
            <div className="w-full rounded-t bg-[#3f7f8c]" style={{ height: `${Math.max(2, (v / max) * 52)}px` }} title={`${L.monthsLong[i]}: ${formatNumber(v, lang)} m³`} />
            <span className="text-[8px] text-ink/50">{L.months[i]}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function SunDial({ summer, winter }: { summer: number; winter: number }) {
  const R = 44;
  const pt = (deg: number) => [50 - Math.cos((deg * Math.PI) / 180) * R, 52 - Math.sin((deg * Math.PI) / 180) * R];
  const [sx, sy] = pt(summer);
  const [wx, wy] = pt(winter);
  return (
    <svg viewBox="0 0 100 60" className="mx-auto mt-2 h-20 w-36" aria-hidden>
      <path d={`M6 52 A44 44 0 0 1 94 52`} fill="none" stroke="#d9cdb0" strokeDasharray="2 2" />
      <line x1="2" x2="98" y1="52" y2="52" stroke="#1d2a22" strokeWidth="0.8" />
      <line x1="50" y1="52" x2={sx} y2={sy} stroke="#d9a25a" strokeWidth="1" />
      <line x1="50" y1="52" x2={wx} y2={wy} stroke="#7a9cb0" strokeWidth="1" />
      <circle cx={sx} cy={sy} r="5" fill="#e9b949" />
      <circle cx={wx} cy={wy} r="4" fill="#b8cbd6" />
      <rect x="47" y="40" width="6" height="12" fill="#3d7a3c" />
      <text x="4" y="59" fontSize="6" fill="#1d2a22" opacity="0.6">S</text>
    </svg>
  );
}

function CapacityGauge({ cap, lang, labels }: { cap: LandAnalysis["capacity"]; lang: Lang; labels: Record<"min" | "bal" | "cool" | "water" | "space", string> }) {
  const max = Math.max(cap.maxBySpace, cap.cooling, cap.maxByWater ?? 0, 1) * 1.05;
  const pos = (v: number) => `${Math.min(100, (v / max) * 100)}%`;
  const n = (x: number) => formatNumber(x, lang);
  const markers = [
    { v: cap.minimum, label: labels.min, c: "#e9c58e" },
    { v: cap.balanced, label: labels.bal, c: "#d9a25a" },
    { v: cap.cooling, label: labels.cool, c: "#c1653f" },
  ];
  return (
    <div className="rounded-2xl bg-sand/10 p-4" dir="ltr">
      <div className="relative h-5 rounded-full bg-sand/15">
        <div className="absolute inset-y-0 left-0 rounded-full bg-sage/70" style={{ width: pos(cap.maxBySpace) }} title={`${labels.space}: ${n(cap.maxBySpace)}`} />
        {cap.maxByWater != null && (
          <div className="absolute inset-y-1 left-0 rounded-full bg-[#7fb3c2]" style={{ width: pos(cap.maxByWater) }} title={`${labels.water}: ${n(cap.maxByWater)}`} />
        )}
        {markers.map((m) => (
          <div key={m.label} className="absolute -top-1 h-7 w-0.5" style={{ left: pos(m.v), backgroundColor: m.c }} title={`${m.label}: ${n(m.v)}`} />
        ))}
      </div>
      <div className="relative mt-1 h-4 text-[10px] text-sand/80">
        {markers.map((m) => (
          <span key={m.label} className="absolute -translate-x-1/2 whitespace-nowrap" style={{ left: pos(m.v) }}>{n(m.v)}</span>
        ))}
      </div>
      <div className="mt-1 flex flex-wrap gap-3 text-[11px] text-sand/80" dir={lang === "fa" ? "rtl" : "ltr"}>
        <span className="flex items-center gap-1"><span className="h-2 w-3 rounded-sm bg-sage/70" />{labels.space}</span>
        {cap.maxByWater != null && <span className="flex items-center gap-1"><span className="h-2 w-3 rounded-sm bg-[#7fb3c2]" />{labels.water}</span>}
        {markers.map((m) => (
          <span key={m.label} className="flex items-center gap-1"><span className="h-3 w-0.5" style={{ backgroundColor: m.c }} />{m.label}</span>
        ))}
      </div>
    </div>
  );
}
