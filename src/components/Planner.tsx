"use client";

import type { Feature, Polygon } from "geojson";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { area } from "@turf/turf";
import { assessSite } from "@/lib/assessment";
import { buildBlueprint } from "@/lib/blueprint";
import { dictionaries, formatNumber, type Lang } from "@/lib/i18n";
import { choosePalette, deriveConditions, rankSpecies } from "@/lib/recommend";
import { dataset } from "@/lib/species";
import type { Blueprint, SiteAnswers, SiteAssessment, SpeciesScore } from "@/lib/types";

const MapView = dynamic(() => import("./MapView"), {
  ssr: false,
  loading: () => <div className="h-full w-full animate-pulse bg-stone-200" />,
});

const PALETTE_COLORS = ["#2f6b3a", "#6b8e23", "#8fbc8f", "#b5651d", "#d2a04a", "#c97b63", "#7aa6a1", "#a3a86b"];

interface Result {
  site: SiteAssessment;
  ranked: SpeciesScore[];
  palette: SpeciesScore[];
  blueprint: Blueprint;
}

export default function Planner() {
  const [lang, setLang] = useState<Lang>("fa");
  const t = dictionaries[lang];
  const [drawing, setDrawing] = useState(false);
  const [boundary, setBoundary] = useState<Feature<Polygon> | null>(null);
  const [answers, setAnswers] = useState<SiteAnswers>({
    soilDepth: "medium",
    salinity: "no",
    windExposure: "moderate",
    goal: "shade",
  });
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [flyTo, setFlyTo] = useState<[number, number] | null>(null);
  const resultsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (result) resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [result]);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "fa" ? "rtl" : "ltr";
  }, [lang]);

  const onBoundary = useCallback((b: Feature<Polygon> | null) => {
    setBoundary(b);
    setResult(null);
    if (b) setDrawing(false);
  }, []);

  const colorFor = useCallback(
    (id: string) => {
      const i = result?.palette.findIndex((p) => p.species.id === id) ?? -1;
      return PALETTE_COLORS[(i >= 0 ? i : 0) % PALETTE_COLORS.length];
    },
    [result],
  );

  async function run() {
    if (!boundary) return;
    setBusy(true);
    try {
      const site = await assessSite(boundary, answers);
      const ranked = rankSpecies(dataset.species, site);
      const palette = choosePalette(ranked);
      const blueprint = buildBlueprint(site, palette.map((p) => p.species));
      setResult({ site, ranked, palette, blueprint });
    } finally {
      setBusy(false);
    }
  }

  const name = (s: SpeciesScore) => (lang === "fa" ? s.species.names.fa : s.species.names.en);
  const n = (x: number, d = 0) => formatNumber(x, lang, d);
  const reasonText = (r: { key: string; value?: string | number }) =>
    (t.reasons[r.key] ?? r.key).replace("{value}", r.value != null ? n(Number(r.value)) : "");

  const areaM2 = useMemo(() => (boundary ? Math.round(area(boundary)) : 0), [boundary]);

  return (
    <div className="flex min-h-screen flex-col bg-stone-50 text-stone-900 lg:h-screen lg:flex-row">
      <aside className="order-2 flex flex-col gap-6 overflow-y-auto p-5 lg:order-1 lg:w-[460px] print:w-full print:overflow-visible">
        <header className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-emerald-900">{t.appName}</h1>
            <p className="text-sm text-stone-600">{t.tagline}</p>
          </div>
          <button
            className="rounded border border-stone-300 px-3 py-1 text-sm hover:bg-stone-100 print:hidden"
            onClick={() => setLang(lang === "fa" ? "en" : "fa")}
          >
            {t.language}
          </button>
        </header>

        <section className="flex flex-col gap-2 print:hidden">
          <h2 className="font-semibold">{t.step1}</h2>
          <p className="text-sm text-stone-600">{t.step1Help}</p>
          <div className="flex flex-wrap gap-2">
            <button
              className="rounded bg-emerald-800 px-3 py-2 text-sm text-white hover:bg-emerald-900"
              onClick={() => setDrawing(true)}
            >
              {boundary ? t.redraw : t.draw}
            </button>
            <button
              className="rounded border border-stone-300 px-3 py-2 text-sm hover:bg-stone-100"
              onClick={() =>
                navigator.geolocation?.getCurrentPosition((p) => setFlyTo([p.coords.longitude, p.coords.latitude]))
              }
            >
              {t.myLocation}
            </button>
          </div>
          {boundary && (
            <p className="text-sm">
              {t.area}: {n(areaM2)} m²
            </p>
          )}
        </section>

        {boundary && (
          <section className="flex flex-col gap-3 print:hidden">
            <h2 className="font-semibold">{t.step2}</h2>
            {(["soilDepth", "salinity", "windExposure", "goal"] as const).map((field) => (
              <label key={field} className="flex flex-col gap-1 text-sm">
                <span>{t[field]}</span>
                <select
                  className="rounded border border-stone-300 bg-white px-2 py-1"
                  value={answers[field]}
                  onChange={(e) => setAnswers({ ...answers, [field]: e.target.value })}
                >
                  {OPTIONS[field].map((o) => (
                    <option key={o} value={o}>
                      {t[`${field}_${o}` as keyof typeof t] as string}
                    </option>
                  ))}
                </select>
              </label>
            ))}
            <button
              className="rounded bg-emerald-800 px-3 py-2 text-white hover:bg-emerald-900 disabled:opacity-60"
              disabled={busy}
              onClick={run}
            >
              {busy ? t.assessing : t.assess}
            </button>
          </section>
        )}

        <div ref={resultsRef} className="flex flex-col gap-6">
          {result && (
            <Results result={result} lang={lang} name={name} n={n} reasonText={reasonText} colorFor={colorFor} />
          )}
        </div>
      </aside>

      <main className="order-1 h-[55vh] lg:order-2 lg:h-auto lg:flex-1 print:h-[60vh]">
        <MapView
          drawing={drawing}
          onBoundary={onBoundary}
          placements={result?.blueprint.placements ?? []}
          colorFor={colorFor}
          flyTo={flyTo}
        />
      </main>
    </div>
  );
}

const OPTIONS = {
  soilDepth: ["shallow", "medium", "deep"],
  salinity: ["no", "some", "high"],
  windExposure: ["sheltered", "moderate", "exposed"],
  goal: ["shade", "water"],
} as const;

function Results({
  result,
  lang,
  name,
  n,
  reasonText,
  colorFor,
}: {
  result: Result;
  lang: Lang;
  name: (s: SpeciesScore) => string;
  n: (x: number, d?: number) => string;
  reasonText: (r: { key: string; value?: string | number }) => string;
  colorFor: (id: string) => string;
}) {
  const t = dictionaries[lang];
  const { site, ranked, palette, blueprint } = result;
  const cond = deriveConditions(site);
  const saving = blueprint.lawnAnnualLitres
    ? Math.round((1 - blueprint.annualLitres / blueprint.lawnAnnualLitres) * 100)
    : 0;
  const others = ranked.filter((r) => !palette.includes(r));

  return (
    <>
      <section className="flex flex-col gap-2">
        <h2 className="font-semibold">{t.step3}</h2>
        {site.warnings.map((w) => (
          <p key={w} className="rounded bg-amber-100 p-2 text-sm text-amber-900">
            {t[w as "climateUnavailable" | "soilUnavailable"]}
          </p>
        ))}
        <dl className="grid grid-cols-2 gap-2 text-sm">
          <Stat label={t.area} value={`${n(site.areaM2)} m²`} />
          {site.elevationM != null && <Stat label={t.elevation} value={`${n(site.elevationM)} m`} />}
          <Stat label={t.hottest} value={`${n(cond.hottestMaxC, 1)} °C`} />
          <Stat label={t.coldest} value={`${n(cond.coldestMinC, 1)} °C`} />
          <Stat label={t.rain} value={`${n(cond.annualPrecipMm)} mm`} />
          <Stat label={t.et0} value={`${n(cond.annualEt0Mm)} mm`} />
          {site.soil.clayPct != null && (
            <Stat
              label={t.soil}
              value={`${n(site.soil.clayPct)}% ${t.clay} · ${n(site.soil.sandPct ?? 0)}% ${t.sand}${
                site.soil.ph != null ? ` · pH ${n(site.soil.ph, 1)}` : ""
              }`}
            />
          )}
        </dl>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="font-semibold">{t.step4}</h2>
        <p className="text-xs text-stone-500">{t.draftData}</p>
        {(["tree", "shrub", "groundcover"] as const).map((form) => (
          <div key={form} className="flex flex-col gap-2">
            <h3 className="text-sm font-medium text-stone-600">{t[form]}</h3>
            {palette
              .filter((p) => p.species.form === form)
              .map((p) => (
                <div key={p.species.id} className="rounded border border-stone-200 bg-white p-3 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className="inline-block h-3 w-3 rounded-full"
                        style={{ backgroundColor: colorFor(p.species.id) }}
                      />
                      <strong>{name(p)}</strong>
                      <em className="text-stone-500" dir="ltr">
                        {p.species.scientificName}
                      </em>
                    </div>
                    <span className="whitespace-nowrap text-emerald-800">
                      {n(blueprint.counts[p.species.id] ?? 0)} {t.plants}
                    </span>
                  </div>
                  <div className="mt-1 text-xs text-stone-500">
                    {t.score} {n(p.score)}/{n(100)}
                  </div>
                  <ul className="mt-1 list-disc ps-5 text-xs text-stone-700">
                    {p.reasons.map((r) => (
                      <li key={r.key}>{reasonText(r)}</li>
                    ))}
                  </ul>
                </div>
              ))}
          </div>
        ))}
        <details className="text-sm print:hidden">
          <summary className="cursor-pointer text-stone-600">{t.otherSpecies}</summary>
          <ul className="mt-2 flex flex-col gap-1">
            {others.map((o) => (
              <li key={o.species.id} className={o.excluded ? "text-stone-400" : ""}>
                {name(o)} · {o.excluded ? t.excludedLabel : `${t.score} ${n(o.score)}`}
                {o.excluded && ` (${o.reasons.filter((r) => r.key.endsWith("fail") || r.key === "water.tooArid").map(reasonText).join(lang === "fa" ? "، " : ", ")})`}
              </li>
            ))}
          </ul>
        </details>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="font-semibold">{t.step5}</h2>
        <dl className="grid grid-cols-2 gap-2 text-sm">
          <Stat label={t.canopy} value={`${n(blueprint.canopyCoverPct)}%`} />
          <Stat label={t.waterYear} value={`${n(blueprint.annualLitres / 1000)} m³`} />
        </dl>
        {saving > 0 && (
          <p className="rounded bg-emerald-50 p-3 text-sm text-emerald-900">
            <strong className="text-lg">{n(saving)}%</strong> {t.vsLawn}
          </p>
        )}
        <h3 className="text-sm font-medium">{t.wateringTitle}</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-stone-300 text-start">
                <th className="p-1 text-start">{t.month}</th>
                {palette.map((p) => (
                  <th key={p.species.id} className="p-1 text-start font-normal">
                    {name(p)}
                  </th>
                ))}
                <th className="p-1 text-start">{t.every}</th>
              </tr>
            </thead>
            <tbody>
              {blueprint.watering.map((m) => (
                <tr key={m.month} className="border-b border-stone-100">
                  <td className="p-1">{t.months[m.month - 1]}</td>
                  {palette.map((p) => (
                    <td key={p.species.id} className="p-1">
                      {n(m.litresPerPlant[p.species.id] ?? 0)}
                    </td>
                  ))}
                  <td className="p-1 whitespace-nowrap">
                    {m.intervalDays ? `${n(m.intervalDays)} ${t.days}` : t.none}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-stone-600">{t.firstYear}</p>
        <button
          className="rounded border border-emerald-800 px-3 py-2 text-sm text-emerald-900 hover:bg-emerald-50 print:hidden"
          onClick={() => window.print()}
        >
          {t.print}
        </button>
      </section>
    </>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded border border-stone-200 bg-white p-2">
      <dt className="text-xs text-stone-500">{label}</dt>
      <dd className="font-medium">{value}</dd>
    </div>
  );
}
