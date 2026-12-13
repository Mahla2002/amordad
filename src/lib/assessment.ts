import { area, centroid } from "@turf/turf";
import type { Feature, Polygon } from "geojson";
import type { MonthlyClimate, SiteAnswers, SiteAssessment, SoilInfo } from "./types";

type Fetch = typeof fetch;

interface OpenMeteoDaily {
  time: string[];
  temperature_2m_max: (number | null)[];
  temperature_2m_min: (number | null)[];
  precipitation_sum: (number | null)[];
  et0_fao_evapotranspiration: (number | null)[];
}

/**
 * Averages daily Open-Meteo history into a typical year of 12 months.
 * Temperatures are averaged; precipitation and ET0 are summed per month and averaged across years.
 */
export function summariseDailyClimate(daily: OpenMeteoDaily): MonthlyClimate[] {
  const acc = Array.from({ length: 12 }, () => ({
    tmax: [] as number[],
    tmin: [] as number[],
    precip: new Map<number, number>(),
    et0: new Map<number, number>(),
  }));
  daily.time.forEach((date, i) => {
    const year = Number(date.slice(0, 4));
    const m = Number(date.slice(5, 7)) - 1;
    const a = acc[m];
    const tmax = daily.temperature_2m_max[i];
    const tmin = daily.temperature_2m_min[i];
    const p = daily.precipitation_sum[i];
    const e = daily.et0_fao_evapotranspiration[i];
    if (tmax != null) a.tmax.push(tmax);
    if (tmin != null) a.tmin.push(tmin);
    if (p != null) a.precip.set(year, (a.precip.get(year) ?? 0) + p);
    if (e != null) a.et0.set(year, (a.et0.get(year) ?? 0) + e);
  });
  const mean = (xs: number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : 0);
  const round1 = (x: number) => Math.round(x * 10) / 10;
  return acc.map((a, i) => ({
    month: i + 1,
    meanMaxTempC: round1(mean(a.tmax)),
    meanMinTempC: round1(mean(a.tmin)),
    precipitationMm: round1(mean([...a.precip.values()])),
    et0Mm: round1(mean([...a.et0.values()])),
  }));
}

export async function fetchClimate(
  lat: number,
  lon: number,
  fetchImpl: Fetch = fetch,
  today = new Date(),
): Promise<{ climate: MonthlyClimate[]; elevationM: number | null }> {
  const lastYear = today.getUTCFullYear() - 1;
  const params = new URLSearchParams({
    latitude: lat.toFixed(4),
    longitude: lon.toFixed(4),
    start_date: `${lastYear - 2}-01-01`,
    end_date: `${lastYear}-12-31`,
    daily: "temperature_2m_max,temperature_2m_min,precipitation_sum,et0_fao_evapotranspiration",
    timezone: "auto",
  });
  const res = await fetchImpl(`https://archive-api.open-meteo.com/v1/archive?${params}`);
  if (!res.ok) throw new Error(`Open-Meteo responded ${res.status}`);
  const body = (await res.json()) as { elevation?: number; daily: OpenMeteoDaily };
  return { climate: summariseDailyClimate(body.daily), elevationM: body.elevation ?? null };
}

interface SoilGridsLayer {
  name: string;
  unit_measure: { d_factor: number };
  depths: { label: string; values: { mean: number | null } }[];
}

export function parseSoilGrids(body: { properties: { layers: SoilGridsLayer[] } }): SoilInfo {
  const get = (name: string) => {
    const layer = body.properties.layers.find((l) => l.name === name);
    const v = layer?.depths[0]?.values.mean;
    return v == null || !layer ? null : Math.round((v / layer.unit_measure.d_factor) * 10) / 10;
  };
  return { clayPct: get("clay"), sandPct: get("sand"), ph: get("phh2o") };
}

export async function fetchSoil(lat: number, lon: number, fetchImpl: Fetch = fetch): Promise<SoilInfo> {
  const params = new URLSearchParams({ lon: lon.toFixed(4), lat: lat.toFixed(4), depth: "5-15cm", value: "mean" });
  for (const p of ["clay", "sand", "phh2o"]) params.append("property", p);
  const res = await fetchImpl(`https://rest.isric.org/soilgrids/v2.0/properties/query?${params}`);
  if (!res.ok) throw new Error(`SoilGrids responded ${res.status}`);
  return parseSoilGrids(await res.json());
}

export async function assessSite(
  boundary: Feature<Polygon>,
  answers: SiteAnswers,
  fetchImpl: Fetch = fetch,
): Promise<SiteAssessment> {
  const [lon, lat] = centroid(boundary).geometry.coordinates as [number, number];
  const warnings: string[] = [];
  const [climateResult, soilResult] = await Promise.allSettled([
    fetchClimate(lat, lon, fetchImpl),
    fetchSoil(lat, lon, fetchImpl),
  ]);
  if (climateResult.status === "rejected") warnings.push("climateUnavailable");
  if (soilResult.status === "rejected") warnings.push("soilUnavailable");
  return {
    boundary,
    centroid: [lon, lat],
    areaM2: Math.round(area(boundary)),
    elevationM: climateResult.status === "fulfilled" ? climateResult.value.elevationM : null,
    climate: climateResult.status === "fulfilled" ? climateResult.value.climate : FALLBACK_TEHRAN_CLIMATE,
    soil: soilResult.status === "fulfilled" ? soilResult.value : { clayPct: null, sandPct: null, ph: null },
    answers,
    warnings,
  };
}

/**
 * Approximate long-term monthly normals for Tehran (Mehrabad), used only when live data is unavailable.
 * Rounded from public climate normals; ET0 estimated.
 */
export const FALLBACK_TEHRAN_CLIMATE: MonthlyClimate[] = [
  { month: 1, meanMaxTempC: 8, meanMinTempC: -1, precipitationMm: 35, et0Mm: 30 },
  { month: 2, meanMaxTempC: 11, meanMinTempC: 1, precipitationMm: 33, et0Mm: 45 },
  { month: 3, meanMaxTempC: 16, meanMinTempC: 6, precipitationMm: 40, et0Mm: 80 },
  { month: 4, meanMaxTempC: 23, meanMinTempC: 11, precipitationMm: 30, et0Mm: 120 },
  { month: 5, meanMaxTempC: 29, meanMinTempC: 17, precipitationMm: 15, et0Mm: 170 },
  { month: 6, meanMaxTempC: 35, meanMinTempC: 22, precipitationMm: 3, et0Mm: 210 },
  { month: 7, meanMaxTempC: 37, meanMinTempC: 25, precipitationMm: 3, et0Mm: 230 },
  { month: 8, meanMaxTempC: 36, meanMinTempC: 24, precipitationMm: 1, et0Mm: 210 },
  { month: 9, meanMaxTempC: 32, meanMinTempC: 20, precipitationMm: 1, et0Mm: 160 },
  { month: 10, meanMaxTempC: 24, meanMinTempC: 13, precipitationMm: 12, et0Mm: 100 },
  { month: 11, meanMaxTempC: 16, meanMinTempC: 6, precipitationMm: 28, et0Mm: 50 },
  { month: 12, meanMaxTempC: 10, meanMinTempC: 1, precipitationMm: 30, et0Mm: 30 },
];
