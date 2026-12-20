"use client";

import type { Feature, Polygon } from "geojson";
import Link from "next/link";
import { useMemo, useState } from "react";
import { getLabels } from "@/i18n/labels";
import { formatNumber, type Lang } from "@/i18n/locales";
import { getMyLand } from "@/i18n/myland";
import { getPlan } from "@/i18n/plan";
import { getStudio } from "@/i18n/studio";
import { crops, speciesById } from "@/lib/data";
import {
  COOLING_COVER_THRESHOLD,
  forecastYear,
  MILESTONES,
  seasonalBenefits,
  type PlantInstance,
  type Range,
} from "@/lib/forecast";
import { waterShareFor } from "@/lib/plan";
import { newPlanId, savePlan, type SavedPlan } from "@/lib/plans";
import type { Blueprint, ExistingPlant, SiteAnswers, SiteAssessment, Species } from "@/lib/types";
import { IrrigationDesign } from "./IrrigationDesign";

type Season = "spring" | "summer" | "autumn" | "winter";
const SEASONS: Season[] = ["spring", "summer", "autumn", "winter"];

interface SaveProps {
  id: string | null;
  name: string;
  setName: (n: string) => void;
  existing: ExistingPlant[];
  answers: SiteAnswers;
  studio: NonNullable<SavedPlan["result"]>["studio"];
  onSaved: (id: string, list: ReturnType<typeof savePlan>) => void;
}

/** Growth, harvest and water outcomes of the current design, plus saving. */
export function Results({
  lang,
  site,
  blueprint,
  chosen,
  instances,
  colorFor,
  boundary,
  saved: plan,
}: {
  lang: Lang;
  site: SiteAssessment;
  blueprint: Blueprint;
  chosen: Species[];
  instances: PlantInstance[];
  colorFor: (id: string) => string;
  boundary: Feature<Polygon>;
  saved: SaveProps;
}) {
  const t = getMyLand(lang);
  const tp = getPlan(lang);
  const ts = getStudio(lang);
  const L = getLabels(lang);
  void L;
  const n = (x: number, d = 0) => formatNumber(x, lang, d);
  const u = lang === "fa" ? { kg: "کیلوگرم", m: "متر", m2: "متر مربع" } : { kg: "kg", m: "m", m2: "m²" };
  const [year, setYear] = useState(10);
  const [savedFlash, setSavedFlash] = useState(false);

  const groundcover = useMemo(
    () =>
      chosen
        .filter((s) => s.form === "groundcover" || s.form === "crop")
        .map((s) => ({ species: s, count: blueprint.counts[s.id] ?? 0 })),
    [chosen, blueprint],
  );
  const water = useMemo(() => waterShareFor(site, chosen, blueprint.counts), [site, chosen, blueprint]);
  const waterShare = water.share;
  const forecast = useMemo(
    () => forecastYear(instances, groundcover, site.areaM2, year, waterShare),
    [instances, groundcover, site.areaM2, year, waterShare],
  );
  const series = useMemo(
    () => Array.from({ length: 51 }, (_, y) => forecastYear(instances, groundcover, site.areaM2, y).canopyCoverPct),
    [instances, groundcover, site.areaM2],
  );
  const benefits = useMemo(() => seasonalBenefits(instances, site.climate.map((m) => m.et0Mm)), [instances, site.climate]);
  const saving = blueprint.lawnAnnualLitres ? Math.round((1 - blueprint.annualLitres / blueprint.lawnAnnualLitres) * 100) : 0;
  const existingCount = instances.filter((i) => i.existing).length;

  function save() {
    const id = plan.id ?? newPlanId();
    const list = savePlan({
      id,
      name: plan.name.trim() || t.defaultPlanName,
      savedAt: new Date().toISOString(),
      boundary,
      answers: plan.answers,
      existing: plan.existing,
      result: { site, paletteIds: chosen.map((s) => s.id), blueprint, studio: plan.studio },
    });
    plan.onSaved(id, list);
    setSavedFlash(true);
    setTimeout(() => setSavedFlash(false), 2000);
  }

  return (
    <div className="flex flex-col">
      <section className="bg-sand/60">
        <div className="mx-auto max-w-6xl px-5 py-12">
          <h2 className="font-display text-3xl font-bold text-forest">{ts.outcomesTitle}</h2>
          <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_340px]">
            <div className="flex flex-col gap-4">
              <div className="no-print rounded-2xl bg-paper p-5 ring-1 ring-forest/10">
                <div className="flex items-baseline justify-between">
                  <span className="text-sm text-ink/65">{t.year}</span>
                  <span className="font-display text-2xl font-bold text-forest">
                    {year === 0 ? t.today : `${n(year)} ${t.yearsFromNow}`}
                  </span>
                </div>
                <div dir="ltr">
                <input
                  type="range"
                  min={0}
                  max={50}
                  value={year}
                  onChange={(e) => setYear(Number(e.target.value))}
                  className="mt-3 w-full accent-[#1e4a2f]"
                  aria-label={t.year}
                />
                <div className="mt-2 flex justify-between text-xs">
                  {MILESTONES.map((m) => (
                    <button
                      key={m}
                      onClick={() => setYear(m)}
                      className={`rounded-full px-2 py-0.5 ${year === m ? "bg-forest text-sand" : "text-ink/60 hover:text-forest"}`}
                    >
                      {n(m)}
                    </button>
                  ))}
                </div>
                </div>
              </div>
              <CoverChart series={series} year={year} setYear={setYear} lang={lang} title={t.chartTitle} />
            </div>

            <aside className="flex flex-col gap-4">
              <div className="rounded-2xl bg-paper p-5 ring-1 ring-forest/10">
                <h3 className="font-display text-lg font-semibold text-forest">
                  {t.forecastTitle} · {t.forecastAt} {n(year)}
                </h3>
                <p className="mt-0.5 text-xs text-ink/55">{t.rangeNote}</p>
                <div className="mt-4 flex flex-col gap-3">
                  <RangeRow label={t.cover} r={forecast.canopyCoverPct} unit="%" n={n} />
                  <RangeRow label={t.canopyArea} r={forecast.canopyAreaM2} unit={u.m2} n={n} />
                  <RangeRow label={t.treeHeight} r={forecast.meanTreeHeightM} unit={u.m} n={n} digits={1} />
                  <RangeRow label={`${t.pollution} ${t.perYear}`} r={forecast.pollutionKgPerYear} unit={u.kg} n={n} digits={1} />
                  <RangeRow label={`${t.carbon} ${t.perYear}`} r={forecast.carbonKgCO2PerYear} unit={u.kg} n={n} />
                </div>
                <p
                  className={`mt-4 rounded-xl p-3 text-xs leading-relaxed ${
                    forecast.canopyCoverPct.likely >= COOLING_COVER_THRESHOLD ? "bg-forest/10 text-forest" : "bg-ochre/15 text-ink/75"
                  }`}
                >
                  {forecast.canopyCoverPct.likely >= COOLING_COVER_THRESHOLD ? t.coolingReached : t.coolingNotYet}
                </p>
              </div>

              {forecast.yields.length > 0 && (
                <div className="rounded-2xl bg-paper p-5 ring-1 ring-forest/10">
                  <h3 className="font-display text-lg font-semibold text-forest">
                    {tp.yieldTitle} · {t.forecastAt} {n(year)}
                  </h3>
                  <div className="mt-3 flex flex-col gap-4">
                    {forecast.yields.map((y) => {
                      const c = crops[y.crop];
                      const fmt = (v: number) => (v >= 10 ? n(v) : v >= 0.1 ? n(v, 1) : n(v * 1000, 1));
                      const unit = y.kg.high > 0 && y.kg.high < 0.1 ? (lang === "fa" ? "گرم" : "g") : u.kg;
                      return (
                        <div key={y.crop}>
                          <div className="text-xs text-ink/60">
                            {c.product[lang]} (
                            {c.unit === "m2"
                              ? `${n(Math.round(y.plants * (speciesById.get(c.species)?.spacingM ?? 1) ** 2))} m²`
                              : `${n(y.plants)} ${t.plants}`}
                            )
                          </div>
                          <div className="mt-1 grid grid-cols-3 gap-1.5 text-center">
                            {(
                              [
                                [tp.yieldMin, y.kg.low],
                                [tp.yieldLikely, y.kg.likely],
                                [tp.yieldMax, y.kg.high],
                              ] as const
                            ).map(([label, v], i) => (
                              <div key={label} className={`rounded-lg px-1 py-1.5 ${i === 1 ? "bg-forest text-sand" : "bg-sand/70"}`}>
                                <div className={`text-[10px] ${i === 1 ? "text-sand/75" : "text-ink/55"}`}>{label}</div>
                                <div className="font-display text-sm font-bold">
                                  {fmt(v)} <span className="text-[10px] font-medium">{unit}</span>
                                </div>
                              </div>
                            ))}
                          </div>
                          <p className="mt-1.5 text-[11px] leading-snug text-ink/60">
                            {c.firstBearing > 0 && c.unit === "plant"
                              ? tp.firstHarvest.replace("{n}", n(c.firstBearing)).replace("{m}", n(c.fullBearing))
                              : tp.seasonHarvest}{" "}
                            {c.note[lang]}
                          </p>
                          <div className="mt-1.5 flex flex-wrap gap-1">
                            {c.factors.map((f) => (
                              <span key={f} className="rounded-full bg-sage/10 px-2 py-0.5 text-[10px] text-forest">
                                {tp.factors[f]}
                              </span>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  {waterShare < 1 && (
                    <p className="mt-3 rounded-lg bg-ochre/15 p-2 text-[11px] leading-snug text-ink/75">
                      {tp.yieldWaterCut.replace("{pct}", n(Math.round(waterShare * 100)))}
                    </p>
                  )}
                  <p className="mt-3 text-[11px] leading-snug text-clay">{t.yieldNote}</p>
                </div>
              )}

              <div className="rounded-2xl bg-paper p-5 ring-1 ring-forest/10">
                <h3 className="font-display text-lg font-semibold text-forest">{t.bestSeason}</h3>
                <p className="mt-1 text-sm font-medium text-clay">{t.seasons[benefits.best as Season]}</p>
                <div className="mt-3 grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-1.5 text-xs">
                  <span className="col-span-2 mt-1 text-ink/60">{t.coolingBySeason}</span>
                  {SEASONS.map((s) => (
                    <Bar key={`c-${s}`} label={t.seasons[s]} v={benefits.cooling[s]} color="#c1653f" />
                  ))}
                  <span className="col-span-2 mt-2 text-ink/60">{t.captureBySeason}</span>
                  {SEASONS.map((s) => (
                    <Bar key={`p-${s}`} label={t.seasons[s]} v={benefits.capture[s]} color="#5f8c7e" />
                  ))}
                </div>
                <p className="mt-3 text-[11px] leading-snug text-ink/55">{t.winterNote}</p>
              </div>
              <Link href={`/${lang}/sources`} className="text-sm text-forest underline-offset-4 hover:underline">
                {t.method} →
              </Link>
            </aside>
          </div>
          {existingCount > 0 && <p className="mt-3 text-xs text-clay">● {t.existing}: {n(existingCount)}</p>}
        </div>
      </section>

      {/* Water */}
      <section className="mx-auto w-full max-w-6xl px-5 py-12">
        <h2 className="font-display text-3xl font-bold text-forest">{t.waterTitle}</h2>
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          <div className="rounded-2xl bg-paper p-5 ring-1 ring-forest/10">
            <div className="text-sm text-ink/60">{t.waterYear}</div>
            <div className="font-display mt-1 text-3xl font-bold text-forest">{n(blueprint.annualLitres / 1000)} m³</div>
          </div>
          {saving > 0 && (
            <div className="rounded-2xl bg-forest p-5 text-sand">
              <div className="font-display text-3xl font-bold">{n(saving)}%</div>
              <div className="text-sm text-sand/80">{t.vsLawn}</div>
            </div>
          )}
        </div>
        <h3 className="mt-8 font-semibold text-forest">{t.wateringTitle}</h3>
        <div className="mt-3 overflow-x-auto rounded-2xl bg-paper ring-1 ring-forest/10">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-forest/10 bg-sand/60">
                <th className="p-2 text-start font-medium">{t.month}</th>
                {chosen.map((sp) => (
                  <th key={sp.id} className="p-2 text-start font-normal">
                    <span className="me-1 inline-block h-2 w-2 rounded-full" style={{ backgroundColor: colorFor(sp.id) }} />
                    {sp.names[lang]}
                  </th>
                ))}
                <th className="p-2 text-start font-medium">{t.every}</th>
              </tr>
            </thead>
            <tbody>
              {blueprint.watering.map((m) => (
                <tr key={m.month} className="border-b border-forest/5">
                  <td className="p-2 font-medium">{t.months[m.month - 1]}</td>
                  {chosen.map((sp) => (
                    <td key={sp.id} className="p-2 tabular-nums">
                      {n(m.litresPerPlant[sp.id] ?? 0)}
                    </td>
                  ))}
                  <td className="whitespace-nowrap p-2">{m.intervalDays ? `${n(m.intervalDays)} ${t.days}` : t.none}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-sm text-ink/65">{t.firstYear}</p>

        <IrrigationDesign lang={lang} site={site} species={chosen} blueprint={blueprint} colorFor={colorFor} />

        <div className="no-print mt-10 flex flex-wrap items-end gap-3 rounded-2xl bg-sand/60 p-5">
          <label className="flex flex-col gap-1 text-sm">
            <span className="text-ink/65">{t.planName}</span>
            <input
              value={plan.name}
              onChange={(e) => plan.setName(e.target.value)}
              placeholder={t.defaultPlanName}
              className="w-64 rounded-lg border border-forest/15 bg-paper px-3 py-2"
            />
          </label>
          <button onClick={save} className="rounded-full bg-forest px-5 py-2.5 text-sm text-sand hover:bg-forest-deep">
            {savedFlash ? `${t.saved} ✓` : t.save}
          </button>
          <button
            onClick={() => window.print()}
            className="rounded-full px-5 py-2.5 text-sm text-forest ring-1 ring-forest/25 hover:bg-forest/5"
          >
            {t.print}
          </button>
          <span className="text-xs text-ink/55">{t.saveHelp}</span>
        </div>
      </section>

    </div>
  );
}

function RangeRow({
  label,
  r,
  unit,
  n,
  digits = 0,
}: {
  label: string;
  r: Range;
  unit: string;
  n: (x: number, d?: number) => string;
  digits?: number;
}) {
  return (
    <div>
      <div className="text-xs text-ink/60">{label}</div>
      <div className="flex items-baseline gap-2">
        <span className="font-display text-xl font-bold text-forest">
          {n(r.likely, digits)} <span className="text-sm font-medium">{unit}</span>
        </span>
        <span className="text-xs text-ink/50">
          ({n(r.low, digits)} – {n(r.high, digits)})
        </span>
      </div>
    </div>
  );
}

function Bar({ label, v, color }: { label: string; v: number; color: string }) {
  return (
    <>
      <span className="text-ink/70">{label}</span>
      <span className="h-2 rounded-full bg-forest/10">
        <span className="block h-2 rounded-full" style={{ width: `${Math.max(2, v * 100)}%`, backgroundColor: color }} />
      </span>
    </>
  );
}

function CoverChart({
  series,
  year,
  setYear,
  lang,
  title,
}: {
  series: Range[];
  year: number;
  setYear: (y: number) => void;
  lang: Lang;
  title: string;
}) {
  const W = 600;
  const H = 180;
  const P = { l: 34, r: 10, t: 12, b: 24 };
  const x = (y: number) => P.l + (y / 50) * (W - P.l - P.r);
  const yv = (v: number) => H - P.b - (v / 100) * (H - P.t - P.b);
  const line = (k: keyof Range) => series.map((r, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${yv(r[k]).toFixed(1)}`).join("");
  const band =
    series.map((r, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${yv(r.high).toFixed(1)}`).join("") +
    [...series]
      .reverse()
      .map((r, i) => `L${x(50 - i).toFixed(1)},${yv(r.low).toFixed(1)}`)
      .join("") +
    "Z";
  const fmt = (v: number) => formatNumber(v, lang);
  return (
    <figure className="rounded-2xl bg-paper p-4 ring-1 ring-forest/10">
      <figcaption className="mb-2 text-sm font-medium text-forest">{title}</figcaption>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full cursor-pointer"
        style={{ direction: "ltr" }}
        onClick={(e) => {
          const rect = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
          const px = ((e.clientX - rect.left) / rect.width) * W;
          setYear(Math.round(Math.min(50, Math.max(0, ((px - P.l) / (W - P.l - P.r)) * 50))));
        }}
      >
        {[0, 20, 40, 60, 80, 100].map((v) => (
          <g key={v}>
            <line x1={P.l} x2={W - P.r} y1={yv(v)} y2={yv(v)} stroke="#1e4a2f" strokeOpacity={v === 40 ? 0.4 : 0.08} strokeDasharray={v === 40 ? "4 4" : undefined} />
            <text x={P.l - 6} y={yv(v) + 3} textAnchor="end" fontSize="10" fill="#1d2a22" opacity="0.55">
              {fmt(v)}%
            </text>
          </g>
        ))}
        {[0, 10, 20, 30, 40, 50].map((y) => (
          <text key={y} x={x(y)} y={H - 6} textAnchor="middle" fontSize="10" fill="#1d2a22" opacity="0.55">
            {fmt(y)}
          </text>
        ))}
        <path d={band} fill="#5f8c7e" opacity="0.22" />
        <path d={line("likely")} fill="none" stroke="#1e4a2f" strokeWidth="2.2" />
        <line x1={x(year)} x2={x(year)} y1={P.t} y2={H - P.b} stroke="#c1653f" strokeWidth="1.5" />
        <circle cx={x(year)} cy={yv(series[year].likely)} r="4.5" fill="#c1653f" />
      </svg>
    </figure>
  );
}
