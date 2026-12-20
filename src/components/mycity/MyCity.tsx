"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import citiesJson from "@/data/cities.json";
import { getCity } from "@/i18n/city";
import { getLabels } from "@/i18n/labels";
import { formatNumber, type Lang } from "@/i18n/locales";
import {
  cityGrid,
  driverOf,
  hotspots,
  nearestName,
  type Cell,
  type City,
  type Metric,
} from "@/lib/city";
import { speciesInZone } from "@/lib/data";
import type { Species } from "@/lib/types";
import { layerRange, RAMPS, rampStops } from "./ramps";

const CityMap = dynamic(() => import("./CityMap"), {
  ssr: false,
  loading: () => <div className="h-full w-full animate-pulse bg-sand" />,
});

const cities = citiesJson as City[];
const METRICS: Metric[] = ["priority", "heat", "pollution", "cover"];
const WATER_RANK = { very_low: 0, low: 1, medium: 2, high: 3 } as const;
const SHADE_RANK = { low: 0, medium: 1, high: 2 } as const;

interface Live {
  pm25?: number;
  pm10?: number;
  no2?: number;
  aqi?: number;
  maxTemp?: number;
}

function streetTrees(city: City, evergreenFirst: boolean): Species[] {
  return speciesInZone(city.zone)
    .filter(
      (s) =>
        s.form === "tree" &&
        s.plannerEligible &&
        s.status !== "cultivated" &&
        s.heatTolerance !== "low",
    )
    .map((s) => ({
      s,
      score:
        SHADE_RANK[s.shadeValue] * 2 -
        WATER_RANK[s.waterNeed] * 1.5 +
        (evergreenFirst && s.leafHabit === "evergreen" ? 2 : 0) +
        (s.status === "native" ? 1 : 0),
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 6)
    .map((x) => x.s);
}

export default function MyCity({ lang }: { lang: Lang }) {
  const t = getCity(lang);
  const L = getLabels(lang);
  const [cityId, setCityId] = useState(cities[0].id);
  const [metric, setMetric] = useState<Metric>("priority");
  const [selected, setSelected] = useState<string | null>(null);
  const [liveState, setLive] = useState<{
    city: string;
    data: Live | "error";
  } | null>(null);
  const city = cities.find((c) => c.id === cityId) ?? cities[0];
  const cells = useMemo(() => cityGrid(city), [city]);
  const spots = useMemo(() => hotspots(city, cells), [city, cells]);
  const cell = cells.find((c) => c.id === selected) ?? null;
  const n = (v: number, d = 0) => formatNumber(v, lang, d);
  const signed = (v: number) =>
    (v > 0 ? "+" : v < 0 ? "−" : "") + n(Math.abs(v), 1);

  const valueText = (c: Cell, m: Metric) =>
    m === "heat"
      ? `${signed(c.heat)} °C`
      : m === "cover"
        ? `${n(c.cover)}%`
        : n(c[m]);
  const describe = (c: Cell) =>
    `${t.layers[metric]}: ${valueText(c, metric)} · ${nearestName(city, c.center, ["heat", "pollution", "cool", "green"])[lang]}`;

  useEffect(() => {
    let cancelled = false;
    const [lon, lat] = city.center;
    const aq = fetch(
      `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}&current=pm2_5,pm10,nitrogen_dioxide,us_aqi`,
    ).then((r) => (r.ok ? r.json() : Promise.reject(r.status)));
    const wx = fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&daily=temperature_2m_max&forecast_days=1&timezone=auto`,
    ).then((r) => (r.ok ? r.json() : Promise.reject(r.status)));
    Promise.allSettled([aq, wx]).then(([a, w]) => {
      if (cancelled) return;
      if (a.status === "rejected" && w.status === "rejected")
        return setLive({ city: city.id, data: "error" });
      const cur = a.status === "fulfilled" ? (a.value.current ?? {}) : {};
      setLive({
        city: city.id,
        data: {
          pm25: cur.pm2_5,
          pm10: cur.pm10,
          no2: cur.nitrogen_dioxide,
          aqi: cur.us_aqi,
          maxTemp:
            w.status === "fulfilled"
              ? w.value.daily?.temperature_2m_max?.[0]
              : undefined,
        },
      });
    });
    return () => {
      cancelled = true;
    };
  }, [city]);

  const live = liveState?.city === city.id ? liveState.data : null;
  const range = useMemo(() => layerRange(cells.map((c) => c[metric])), [cells, metric]);
  const stops = rampStops(metric, range[0], range[1]);
  const gradient = `linear-gradient(to ${lang === "fa" ? "left" : "right"}, ${stops.map(([, c]) => c).join(", ")})`;
  const driver = cell ? driverOf(cell, cells) : null;
  const trees = streetTrees(city, driver === "pollution");
  const mean = (k: "pollution" | "cover") =>
    cells.reduce((s, c) => s + c[k], 0) / Math.max(1, cells.length);
  const lowLabel = metric === "heat" ? t.cooler : t.low;
  const highLabel = metric === "heat" ? t.hotter : t.high;
  const legendEnds =
    metric === "heat"
      ? [`${signed(range[0])} °C`, `${signed(range[1])} °C`]
      : [
          `${n(range[0])}${t.legendUnit[metric]}`,
          `${n(range[1])}${t.legendUnit[metric]}`,
        ];

  return (
    <div className="mx-auto max-w-6xl px-5 py-10">
      <h1 className="font-display text-3xl font-bold text-forest md:text-4xl">
        {t.title}
      </h1>
      <p className="mt-3 max-w-3xl text-ink/75">{t.intro}</p>

      <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
        <div
          className="flex flex-wrap items-center gap-2"
          role="radiogroup"
          aria-label={t.city}
        >
          <span className="text-sm font-semibold text-ink/60">{t.city}</span>
          {cities.map((c) => (
            <button
              key={c.id}
              type="button"
              role="radio"
              aria-checked={c.id === cityId}
              onClick={() => {
                setCityId(c.id);
                setSelected(null);
              }}
              className={`rounded-full border px-3 py-1 text-sm transition ${
                c.id === cityId
                  ? "border-forest bg-forest text-sand"
                  : "border-forest/20 bg-white text-ink hover:border-forest/50"
              }`}
            >
              {c.name[lang]}
            </button>
          ))}
        </div>
        <div
          className="flex flex-wrap items-center gap-2"
          role="radiogroup"
          aria-label={t.layer}
        >
          <span className="text-sm font-semibold text-ink/60">{t.layer}</span>
          {METRICS.map((m) => (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={m === metric}
              onClick={() => setMetric(m)}
              className={`flex items-center gap-2 rounded-full border px-3 py-1 text-sm transition ${
                m === metric
                  ? "border-ink bg-ink text-white"
                  : "border-ink/15 bg-white text-ink hover:border-ink/40"
              }`}
            >
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ background: RAMPS[m][m === "heat" ? 4 : 3] }}
              />
              {t.layers[m]}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-[1fr_340px]">
        <div>
          <div className="relative h-[520px] overflow-hidden rounded-2xl border border-forest/15 bg-sand">
            <CityMap
              city={city}
              cells={cells}
              metric={metric}
              hotspots={spots}
              selected={selected}
              onSelect={setSelected}
              describe={describe}
            />
            <div className="pointer-events-none absolute bottom-8 end-3 w-64 rounded-xl bg-white/95 p-3 text-xs shadow-md">
              <div className="font-semibold text-ink">{t.layers[metric]}</div>
              <div
                className="mt-2 h-3 rounded"
                style={{ background: gradient }}
              />
              <div className="mt-1 flex justify-between text-ink/70">
                <span>
                  {lowLabel} · <bdi dir="ltr">≤ {legendEnds[0]}</bdi>
                </span>
                <span>
                  {highLabel} · <bdi dir="ltr">≥ {legendEnds[1]}</bdi>
                </span>
              </div>
              <p className="mt-2 leading-snug text-ink/65">
                {t.layerHelp[metric]}
              </p>
            </div>
          </div>
          <p className="mt-2 text-sm text-ink/60">{t.clickCell}</p>
        </div>

        <aside className="space-y-4">
          {cell ? (
            <section className="rounded-2xl border border-forest/15 bg-white p-4">
              <div className="text-xs font-semibold uppercase tracking-wide text-ink/50">
                {t.selected}
              </div>
              <div className="mt-1 font-display text-lg font-bold text-forest">
                {t.near}{" "}
                {
                  nearestName(city, cell.center, [
                    "heat",
                    "pollution",
                    "cool",
                    "green",
                  ])[lang]
                }
              </div>
              <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
                <Stat
                  label={t.priorityValue}
                  value={`${n(cell.priority)} / ${n(100)}`}
                />
                <Stat
                  label={t.heatValue}
                  value={`${signed(cell.heat)} °C`}
                  sub={t.vsAverage}
                />
                <Stat
                  label={t.pollutionValue}
                  value={n(cell.pollution)}
                  sub={`${t.vsAverage}: ${n(mean("pollution"))}`}
                />
                <Stat
                  label={t.coverValue}
                  value={`${n(cell.cover)}%`}
                  sub={`${t.vsAverage}: ${n(mean("cover"))}%`}
                />
              </dl>
              {driver && (
                <>
                  <div className="mt-4 text-sm font-semibold text-ink">
                    {t.actionsTitle}
                  </div>
                  <div className="mt-1 inline-block rounded-full bg-clay/10 px-2 py-0.5 text-xs font-semibold text-clay">
                    {t.drivers[driver]}
                  </div>
                  <p className="mt-2 text-sm leading-relaxed text-ink/75">
                    {t.actions[driver]}
                  </p>
                </>
              )}
              <Link
                href={`/${lang}/my-land?lat=${cell.center[1].toFixed(5)}&lon=${cell.center[0].toFixed(5)}&side=60`}
                className="mt-4 inline-flex rounded-full bg-forest px-4 py-2 text-sm font-semibold text-sand hover:bg-forest-deep"
              >
                {t.planHere}
              </Link>
            </section>
          ) : null}

          <section className="rounded-2xl border border-forest/15 bg-white p-4">
            <h2 className="font-display text-base font-bold text-forest">
              {t.hotspotsTitle}
            </h2>
            <p className="mt-1 text-xs text-ink/60">{t.hotspotsHelp}</p>
            <ol className="mt-3 space-y-1">
              {spots.map((h, i) => (
                <li key={h.cell.id}>
                  <button
                    type="button"
                    onClick={() => setSelected(h.cell.id)}
                    className={`flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-start text-sm transition hover:bg-sand ${
                      selected === h.cell.id ? "bg-sand" : ""
                    }`}
                  >
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-ink text-xs font-bold text-white">
                      {n(i + 1)}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium text-ink">
                        {h.name[lang]}
                      </span>
                      <span className="block text-xs text-ink/55">
                        {t.drivers[h.driver]}
                      </span>
                    </span>
                    <span className="text-xs tabular-nums text-ink/70">
                      {n(h.cell.priority)}
                    </span>
                  </button>
                </li>
              ))}
            </ol>
          </section>

          <section className="rounded-2xl border border-forest/15 bg-white p-4">
            <h2 className="font-display text-base font-bold text-forest">
              {t.liveTitle}
            </h2>
            <p className="mt-1 text-xs text-ink/60">{t.liveHelp}</p>
            {live === "error" ? (
              <p className="mt-3 text-sm text-ink/60">{t.liveUnavailable}</p>
            ) : live === null ? (
              <div className="mt-3 h-14 animate-pulse rounded bg-sand" />
            ) : (
              <dl className="mt-3 grid grid-cols-3 gap-2 text-sm">
                <Stat
                  label={t.aqi}
                  value={live.aqi != null ? n(live.aqi) : "–"}
                />
                <Stat
                  label={t.pm25}
                  value={live.pm25 != null ? `${n(live.pm25)} µg/m³` : "–"}
                />
                <Stat
                  label={t.maxTemp}
                  value={live.maxTemp != null ? `${n(live.maxTemp)} °C` : "–"}
                />
                <Stat
                  label={t.pm10}
                  value={live.pm10 != null ? `${n(live.pm10)} µg/m³` : "–"}
                />
                <Stat
                  label={t.no2}
                  value={live.no2 != null ? `${n(live.no2)} µg/m³` : "–"}
                />
              </dl>
            )}
          </section>
        </aside>
      </div>

      <section className="mt-8 rounded-2xl border border-forest/15 bg-white p-5">
        <h2 className="font-display text-lg font-bold text-forest">
          {t.speciesTitle}
        </h2>
        <ul className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {trees.map((s) => (
            <li
              key={s.id}
              className="rounded-xl border border-forest/10 bg-paper p-3"
            >
              <div className="font-semibold text-ink">{s.names[lang]}</div>
              <div className="text-xs italic text-ink/55" dir="ltr">
                {s.scientificName}
              </div>
              <div className="mt-2 flex flex-wrap gap-1 text-xs">
                <span className="rounded-full bg-sage/15 px-2 py-0.5">
                  {L.leafHabit[s.leafHabit]}
                </span>
                <span className="rounded-full bg-sky-100 px-2 py-0.5">
                  {t.water}: {L.waterNeed[s.waterNeed]}
                </span>
              </div>
            </li>
          ))}
        </ul>
        <Link
          href={`/${lang}/plants/${city.zone}`}
          className="mt-3 inline-block text-sm font-semibold text-forest underline"
        >
          {t.allPlants}
        </Link>
      </section>

      <section className="mt-6 rounded-2xl bg-sand/70 p-5 text-sm leading-relaxed text-ink/75">
        <h2 className="font-display text-base font-bold text-forest">
          {t.method}
        </h2>
        <p className="mt-2">{t.methodText}</p>
        <p className="mt-2">{t.methodNext}</p>
      </section>
    </div>
  );
}

function Stat({
  label,
  value,
  sub,
}: {
  label: string;
  value: string;
  sub?: string;
}) {
  return (
    <div className="rounded-lg bg-paper px-2 py-1.5">
      <dt className="text-[11px] text-ink/55">{label}</dt>
      <dd className="font-semibold tabular-nums text-ink">
        <bdi dir="ltr">{value}</bdi>
      </dd>
      {sub && <dd className="text-[10px] text-ink/45">{sub}</dd>}
    </div>
  );
}
