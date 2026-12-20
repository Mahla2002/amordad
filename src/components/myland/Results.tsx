"use client";

import type { Feature, Polygon } from "geojson";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useMemo, useState } from "react";
import { SpeciesDetail } from "@/components/plants/SpeciesDetail";
import { getLabels } from "@/i18n/labels";
import { formatNumber, type Lang } from "@/i18n/locales";
import { getMyLand } from "@/i18n/myland";
import { crops, soilById, speciesById, zoneById } from "@/lib/data";
import {
  COOLING_COVER_THRESHOLD,
  forecastYear,
  MILESTONES,
  seasonalBenefits,
  type PlantInstance,
  type Range,
} from "@/lib/forecast";
import type { LayoutId } from "@/lib/blueprint";
import { plantingMonths } from "@/lib/calendar";
import { waterShareFor, type PlanItem, type PlanSuggestion } from "@/lib/plan";
import { savePlan, newPlanId } from "@/lib/plans";
import { deriveConditions } from "@/lib/recommend";
import type { Blueprint, ExistingPlant, SiteAnswers, SiteAssessment, Species, SpeciesScore } from "@/lib/types";
import { getPlan } from "@/i18n/plan";
import { IrrigationDesign } from "./IrrigationDesign";
import { LayoutPicker } from "./LayoutPicker";
import { MonthChips } from "@/components/plants/MonthChips";
import { PlanEditor } from "./PlanEditor";
import type { Season } from "./Scene3D";

const Scene3D = dynamic(() => import("./Scene3D"), {
  ssr: false,
  loading: () => <div className="h-full w-full animate-pulse bg-sand" />,
});

export interface Result {
  site: SiteAssessment;
  ranked: SpeciesScore[];
  palette: SpeciesScore[];
}

export interface PlanState {
  blueprint: Blueprint;
  suggestion: PlanSuggestion;
  requested: Record<string, number>;
  species: Species[];
}

interface PlanProps {
  id: string | null;
  name: string;
  setName: (n: string) => void;
  existing: ExistingPlant[];
  answers: SiteAnswers;
  onSaved: (id: string, list: ReturnType<typeof savePlan>) => void;
}

const SEASONS: Season[] = ["spring", "summer", "autumn", "winter"];
const SEASON_MONTH: Record<Season, number> = { spring: 4, summer: 7, autumn: 11, winter: 1 };

export function Results({
  lang,
  result,
  plan: planState,
  items,
  setItems,
  layout,
  setLayout,
  instances,
  colorFor,
  boundary,
  saved: plan,
}: {
  lang: Lang;
  result: Result;
  plan: PlanState;
  items: PlanItem[];
  setItems: (fn: (items: PlanItem[]) => PlanItem[]) => void;
  layout: LayoutId;
  setLayout: (l: LayoutId) => void;
  instances: PlantInstance[];
  colorFor: (id: string) => string;
  boundary: Feature<Polygon>;
  saved: PlanProps;
}) {
  const t = getMyLand(lang);
  const tp = getPlan(lang);
  const L = getLabels(lang);
  const n = (x: number, d = 0) => formatNumber(x, lang, d);
  const u = lang === "fa" ? { kg: "کیلوگرم", m: "متر", m2: "متر مربع" } : { kg: "kg", m: "m", m2: "m²" };
  const { site, ranked, palette } = result;
  const { blueprint } = planState;
  const chosen = planState.species;
  const cond = deriveConditions(site);
  const zone = zoneById.get(site.zone)!;
  const [detail, setDetail] = useState<Species | null>(null);
  const [year, setYear] = useState(10);
  const [month, setMonth] = useState(7);
  const season: Season = month >= 3 && month <= 5 ? "spring" : month >= 6 && month <= 8 ? "summer" : month >= 9 && month <= 11 ? "autumn" : "winter";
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
  const soilGroup = site.soil.wrbClass ? soilById.get(site.soil.wrbClass.toLowerCase()) : undefined;
  const reasonText = (r: { key: string; value?: string | number }) =>
    (t.reasons[r.key] ?? tp.reasons[r.key] ?? r.key).replace("{value}", r.value != null ? n(Number(r.value), 1) : "");
  const others = ranked.filter((r) => !palette.includes(r));
  const inPlan = (id: string) => items.some((i) => i.speciesId === id);
  const toggleInPlan = (id: string) =>
    setItems((list) => (list.some((i) => i.speciesId === id) ? list.filter((i) => i.speciesId !== id) : [...list, { speciesId: id, count: null }]));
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
      result: { site, paletteIds: palette.map((p) => p.species.id), blueprint, items, layout },
    });
    plan.onSaved(id, list);
    setSavedFlash(true);
    setTimeout(() => setSavedFlash(false), 2000);
  }

  return (
    <div className="flex flex-col">
      {/* Site */}
      <section className="bg-forest text-sand">
        <div className="mx-auto max-w-6xl px-5 py-12">
          <h2 className="font-display text-3xl font-bold">{t.siteTitle}</h2>
          {site.warnings.map((w) => (
            <p key={w} className="mt-4 rounded-xl bg-ochre/20 p-3 text-sm text-sand">
              {t[w as "outsideIran" | "climateUnavailable" | "soilUnavailable"]}
            </p>
          ))}
          <div className="mt-6 grid gap-6 md:grid-cols-[1fr_2fr]">
            <Link
              href={`/${lang}/plants/${zone.id}`}
              className="rounded-2xl bg-sand/10 p-5 transition hover:bg-sand/15"
            >
              <div className="text-xs text-sand/70">{t.zone}</div>
              <div className="mt-1 flex items-center gap-2">
                <span className="h-3 w-3 rounded-full" style={{ backgroundColor: zone.color }} />
                <span className="font-display text-xl font-semibold">{zone.name[lang]}</span>
              </div>
              <div className="mt-3 text-xs text-sand/70">{t.koppen}</div>
              <div className="font-mono text-lg">{site.koppen ?? "—"}</div>
            </Link>
            <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
              <Stat label={t.area} value={`${n(site.areaM2)} m²`} />
              {site.elevationM != null && <Stat label={t.elevation} value={`${n(site.elevationM)} m`} />}
              <Stat label={t.hottest} value={`${n(cond.hottestMaxC, 1)} °C`} />
              <Stat label={t.coldest} value={`${n(cond.coldestMinC, 1)} °C`} />
              {site.absoluteMinC != null && site.absoluteMaxC != null && (
                <Stat label={t.extremes} value={`${n(site.absoluteMinC, 1)} … ${n(site.absoluteMaxC, 1)} °C`} />
              )}
              <Stat label={t.rain} value={`${n(cond.annualPrecipMm)} mm`} />
              <Stat label={t.et0} value={`${n(cond.annualEt0Mm)} mm`} />
              <Stat label={t.aridity} value={n(cond.aridityIndex, 2)} />
              {site.soil.clayPct != null && (
                <Stat
                  label={t.soil}
                  value={`${n(site.soil.clayPct)}% ${t.clay} · ${n(site.soil.sandPct ?? 0)}% ${t.sand}${site.soil.ph != null ? ` · pH ${n(site.soil.ph, 1)}` : ""}`}
                />
              )}
              {site.soil.wrbClass && (
                <Stat
                  label={t.soilClass}
                  value={`${soilGroup ? soilGroup.name[lang] : site.soil.wrbClass}${site.soil.wrbProbability != null ? ` · ${n(site.soil.wrbProbability)}% ${t.probability}` : ""}`}
                  href={soilGroup ? `/${lang}/soils#${soilGroup.id}` : undefined}
                />
              )}
            </dl>
          </div>
          <p className="mt-5 text-xs text-sand/60">{t.dataNote}</p>
        </div>
      </section>

      {/* Plants */}
      <section className="mx-auto w-full max-w-6xl px-5 py-12">
        <h2 className="font-display text-3xl font-bold text-forest">{t.plantsTitle}</h2>
        <p className="mt-2 text-sm text-ink/65">{t.plantsNote}</p>
        <div className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {palette.map((p) => {
            const on = inPlan(p.species.id);
            return (
              <div
                key={p.species.id}
                className={`flex flex-col gap-2 rounded-2xl bg-paper p-5 text-start shadow-sm ring-1 transition hover:shadow-md ${on ? "ring-forest/25" : "ring-forest/10 opacity-70"}`}
              >
                <button onClick={() => setDetail(p.species)} className="flex items-start justify-between gap-3 text-start">
                  <div className="flex items-center gap-2">
                    <span className="h-3.5 w-3.5 shrink-0 rounded-full" style={{ backgroundColor: colorFor(p.species.id) }} />
                    <div>
                      <div className="font-display font-semibold text-forest">{p.species.names[lang]}</div>
                      <div className="text-xs italic text-ink/55" dir="ltr">
                        {p.species.scientificName}
                      </div>
                    </div>
                  </div>
                  <div className="text-end">
                    <div className="font-display text-xl font-bold text-clay">{n(p.score)}</div>
                    <div className="text-[10px] text-ink/50">{t.fit}</div>
                  </div>
                </button>
                <div className="text-xs text-ink/60">
                  {L.form[p.species.form]} ·{" "}
                  {blueprint.bedsM2?.[p.species.id] != null
                    ? `${n(blueprint.bedsM2[p.species.id])} m²`
                    : `${n(blueprint.counts[p.species.id] ?? 0)} ${t.plants}`}
                </div>
                <div className="flex items-center gap-2 text-[11px] text-ink/60">
                  <span>{tp.plantIn}:</span>
                  <MonthChips months={plantingMonths(p.species, site.climate)} lang={lang} />
                </div>
                <ul className="mt-1 flex flex-wrap gap-1.5">
                  {p.reasons.map((r) => (
                    <li key={r.key} className="rounded-full bg-sand px-2 py-0.5 text-[11px] text-ink/75">
                      {reasonText(r)}
                    </li>
                  ))}
                </ul>
                <button
                  onClick={() => toggleInPlan(p.species.id)}
                  aria-pressed={on}
                  className={`no-print mt-auto self-start rounded-full px-3 py-1 text-xs transition ${on ? "bg-forest text-sand" : "text-forest ring-1 ring-forest/25 hover:bg-forest/5"}`}
                >
                  {on ? `✓ ${tp.selected}` : `+ ${tp.addPlant.replace("…", "")}`}
                </button>
              </div>
            );
          })}
        </div>
        <details className="no-print mt-6 text-sm">
          <summary className="cursor-pointer text-forest">{t.otherSpecies}</summary>
          <ul className="mt-3 grid gap-x-6 gap-y-1 sm:grid-cols-2">
            {others.map((o) => (
              <li key={o.species.id} className={o.excluded ? "text-ink/40" : "text-ink/75"}>
                {o.species.names[lang]} ·{" "}
                {o.excluded
                  ? `${t.notSuitable}: ${o.reasons
                      .filter((r) => /fail|depth|\.ph$|tooArid|habitat|season\.none|rainOnly/.test(r.key))
                      .map(reasonText)
                      .join(lang === "fa" ? "، " : ", ")}`
                  : `${t.fit} ${n(o.score)}`}
              </li>
            ))}
          </ul>
        </details>
      </section>

      {/* Plan and layout */}
      <section className="mx-auto w-full max-w-6xl px-5 pb-12">
        <PlanEditor
          lang={lang}
          site={site}
          ranked={ranked}
          items={items}
          setItems={setItems}
          plan={planState}
          colorFor={colorFor}
          water={water}
          onDetail={setDetail}
        />
        <LayoutPicker lang={lang} site={site} layout={layout} setLayout={setLayout} />
      </section>

      {/* 3D and forecast */}
      <section className="bg-sand/60">
        <div className="mx-auto max-w-6xl px-5 py-12">
          <h2 className="font-display text-3xl font-bold text-forest">{t.sceneTitle}</h2>
          <p className="mt-1 text-sm text-ink/60">{t.sceneHelp}</p>
          <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_340px]">
            <div className="flex flex-col gap-4">
              <div className="h-[460px] overflow-hidden rounded-2xl bg-paper shadow-sm ring-1 ring-forest/10 md:h-[540px]">
                <Scene3D
                  plants={instances}
                  groundcover={groundcover}
                  boundary={boundary.geometry.coordinates[0] as [number, number][]}
                  centroid={site.centroid}
                  year={year}
                  month={month}
                  climate={site.climate}
                  features={blueprint.features}
                  bedsM2={blueprint.bedsM2 ?? {}}
                  lang={lang}
                  labels={{
                    planned: t.planned,
                    existing: t.existing,
                    age: t.ageNow,
                    height: t.heightNow,
                    canopy: t.canopyNow,
                    yrs: t.yearsShort,
                    blossom: tp.legendBlossom,
                    fruit: tp.legendFruit,
                    bare: tp.legendBare,
                  }}
                />
              </div>
              <div className="no-print flex flex-col gap-2">
                <div className="flex flex-wrap gap-2">
                  {SEASONS.map((s) => (
                    <button
                      key={s}
                      onClick={() => setMonth(SEASON_MONTH[s])}
                      className={`flex-1 rounded-full px-4 py-2 text-sm transition ${
                        season === s ? "bg-forest text-sand" : "bg-paper text-forest ring-1 ring-forest/15 hover:bg-forest/5"
                      }`}
                    >
                      {t.seasons[s]}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-12 gap-1" dir="ltr" role="group" aria-label={tp.month}>
                  {L.months.map((m, i) => (
                    <button
                      key={m}
                      onClick={() => setMonth(i + 1)}
                      title={L.monthsAlt[i] || L.monthsLong[i]}
                      aria-pressed={month === i + 1}
                      className={`rounded-md py-1 text-[11px] transition ${
                        month === i + 1 ? "bg-sage text-paper" : "bg-paper text-ink/60 ring-1 ring-forest/10 hover:text-forest"
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>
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

      {detail && <SpeciesDetail species={detail} lang={lang} onClose={() => setDetail(null)} />}
    </div>
  );
}

function Stat({ label, value, href }: { label: string; value: string; href?: string }) {
  const body = (
    <>
      <dt className="text-xs text-sand/65">{label}</dt>
      <dd className="mt-0.5 font-medium">{value}</dd>
    </>
  );
  return href ? (
    <Link href={href} className="rounded-xl bg-sand/10 p-3 transition hover:bg-sand/15">
      {body}
    </Link>
  ) : (
    <div className="rounded-xl bg-sand/10 p-3">{body}</div>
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
