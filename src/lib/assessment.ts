import { area, centroid } from "@turf/turf";
import type { Feature, Polygon } from "geojson";
import { isInIran, koppen, nearestZone } from "./climate";
import type { MonthlyClimate, SiteAnswers, SiteAssessment, SoilInfo } from "./types";

type Fetch = typeof fetch;

interface OpenMeteoDaily {
  time: string[];
  temperature_2m_max: (number | null)[];
  temperature_2m_min: (number | null)[];
  precipitation_sum: (number | null)[];
  et0_fao_evapotranspiration: (number | null)[];
}

export interface ClimateSummary {
  monthly: MonthlyClimate[];
  absoluteMinC: number | null;
  absoluteMaxC: number | null;
}

/**
 * Averages daily Open-Meteo history into a typical year of 12 months.
 * Temperatures are averaged; precipitation and ET0 are summed per month and averaged across years.
 */
export function summariseDailyClimate(daily: OpenMeteoDaily): ClimateSummary {
  const acc = Array.from({ length: 12 }, () => ({
    tmax: [] as number[],
    tmin: [] as number[],
    precip: new Map<number, number>(),
    et0: new Map<number, number>(),
  }));
  let absMin: number | null = null;
  let absMax: number | null = null;
  daily.time.forEach((date, i) => {
    const year = Number(date.slice(0, 4));
    const a = acc[Number(date.slice(5, 7)) - 1];
    const tmax = daily.temperature_2m_max[i];
    const tmin = daily.temperature_2m_min[i];
    const p = daily.precipitation_sum[i];
    const e = daily.et0_fao_evapotranspiration[i];
    if (tmax != null) {
      a.tmax.push(tmax);
      absMax = absMax == null ? tmax : Math.max(absMax, tmax);
    }
    if (tmin != null) {
      a.tmin.push(tmin);
      absMin = absMin == null ? tmin : Math.min(absMin, tmin);
    }
    if (p != null) a.precip.set(year, (a.precip.get(year) ?? 0) + p);
    if (e != null) a.et0.set(year, (a.et0.get(year) ?? 0) + e);
  });
  const mean = (xs: number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : 0);
  const round1 = (x: number) => Math.round(x * 10) / 10;
  return {
    monthly: acc.map((a, i) => ({
      month: i + 1,
      meanMaxTempC: round1(mean(a.tmax)),
      meanMinTempC: round1(mean(a.tmin)),
      precipitationMm: round1(mean([...a.precip.values()])),
      et0Mm: round1(mean([...a.et0.values()])),
    })),
    absoluteMinC: absMin,
    absoluteMaxC: absMax,
  };
}

/** Uses the last five complete years, enough to include at least one cold winter and one hot summer. */
export async function fetchClimate(
  lat: number,
  lon: number,
  fetchImpl: Fetch = fetch,
  today = new Date(),
): Promise<ClimateSummary & { elevationM: number | null }> {
  const lastYear = today.getUTCFullYear() - 1;
  const params = new URLSearchParams({
    latitude: lat.toFixed(4),
    longitude: lon.toFixed(4),
    start_date: `${lastYear - 4}-01-01`,
    end_date: `${lastYear}-12-31`,
    daily: "temperature_2m_max,temperature_2m_min,precipitation_sum,et0_fao_evapotranspiration",
    timezone: "auto",
  });
  const res = await fetchImpl(`https://archive-api.open-meteo.com/v1/archive?${params}`);
  if (!res.ok) throw new Error(`Open-Meteo responded ${res.status}`);
  const body = (await res.json()) as { elevation?: number; daily: OpenMeteoDaily };
  return { ...summariseDailyClimate(body.daily), elevationM: body.elevation ?? null };
}

interface SoilGridsLayer {
  name: string;
  unit_measure: { d_factor: number };
  depths: { label: string; values: { mean: number | null } }[];
}

export function parseSoilGrids(body: { properties: { layers: SoilGridsLayer[] } }) {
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
  const classParams = new URLSearchParams({ lon: lon.toFixed(4), lat: lat.toFixed(4), number_classes: "3" });
  const [props, cls] = await Promise.allSettled([
    fetchImpl(`https://rest.isric.org/soilgrids/v2.0/properties/query?${params}`).then((r) => {
      if (!r.ok) throw new Error(`SoilGrids responded ${r.status}`);
      return r.json();
    }),
    fetchImpl(`https://rest.isric.org/soilgrids/v2.0/classification/query?${classParams}`).then((r) => {
      if (!r.ok) throw new Error(`SoilGrids responded ${r.status}`);
      return r.json() as Promise<{ wrb_class_name?: string; wrb_class_probability?: [string, number][] }>;
    }),
  ]);
  if (props.status === "rejected" && cls.status === "rejected") throw props.reason;
  const base = props.status === "fulfilled" ? parseSoilGrids(props.value) : { clayPct: null, sandPct: null, ph: null };
  const top = cls.status === "fulfilled" ? cls.value.wrb_class_probability?.[0] : undefined;
  return {
    ...base,
    wrbClass: cls.status === "fulfilled" ? (cls.value.wrb_class_name ?? null) : null,
    wrbProbability: top ? top[1] : null,
  };
}

export async function assessSite(
  boundary: Feature<Polygon>,
  answers: SiteAnswers,
  fetchImpl: Fetch = fetch,
): Promise<SiteAssessment> {
  const [lon, lat] = centroid(boundary).geometry.coordinates as [number, number];
  const warnings: string[] = [];
  if (!isInIran(lat, lon)) warnings.push("outsideIran");
  const [climateResult, soilResult] = await Promise.allSettled([
    fetchClimate(lat, lon, fetchImpl),
    fetchSoil(lat, lon, fetchImpl),
  ]);
  const { zone } = nearestZone(lat, lon);
  let climate: MonthlyClimate[];
  let absoluteMinC: number | null = null;
  let absoluteMaxC: number | null = null;
  let elevationM: number | null = null;
  if (climateResult.status === "fulfilled") {
    ({ monthly: climate, absoluteMinC, absoluteMaxC, elevationM } = climateResult.value);
  } else {
    warnings.push("climateUnavailable");
    climate = FALLBACK_CLIMATE[zone];
  }
  if (soilResult.status === "rejected") warnings.push("soilUnavailable");
  return {
    boundary,
    centroid: [lon, lat],
    areaM2: Math.round(area(boundary)),
    elevationM,
    climate,
    absoluteMinC,
    absoluteMaxC,
    koppen: koppen(climate),
    zone,
    soil:
      soilResult.status === "fulfilled"
        ? soilResult.value
        : { clayPct: null, sandPct: null, ph: null, wrbClass: null, wrbProbability: null },
    answers,
    warnings,
  };
}

const normals = (rows: [number, number, number, number][]): MonthlyClimate[] =>
  rows.map(([meanMaxTempC, meanMinTempC, precipitationMm, et0Mm], i) => ({
    month: i + 1,
    meanMaxTempC,
    meanMinTempC,
    precipitationMm,
    et0Mm,
  }));

/**
 * Rounded long-term monthly normals for one reference city per zone, used only when live data is unavailable.
 * [mean max °C, mean min °C, precipitation mm, reference ET0 mm]. ET0 values are estimates.
 */
export const FALLBACK_CLIMATE: Record<SiteAssessment["zone"], MonthlyClimate[]> = {
  // Rasht
  hyrcanian: normals([
    [11, 3, 140, 25], [11, 3, 120, 30], [13, 5, 125, 50], [19, 9, 75, 80], [24, 14, 55, 115], [28, 18, 45, 135],
    [30, 21, 40, 140], [30, 21, 90, 125], [27, 18, 175, 90], [22, 13, 230, 55], [17, 8, 190, 35], [13, 5, 160, 25],
  ]),
  // Khorramabad
  zagros: normals([
    [9, -2, 80, 25], [12, 0, 75, 40], [16, 4, 85, 70], [22, 8, 60, 110], [29, 12, 20, 170], [36, 16, 1, 220],
    [39, 20, 1, 240], [38, 19, 0, 220], [34, 14, 1, 170], [27, 9, 25, 110], [18, 4, 60, 55], [11, 0, 80, 30],
  ]),
  // Tabriz
  highlands: normals([
    [3, -6, 20, 20], [6, -4, 22, 30], [12, 1, 35, 60], [19, 6, 45, 95], [24, 10, 40, 135], [30, 15, 15, 175],
    [34, 19, 5, 195], [33, 19, 3, 180], [28, 14, 5, 130], [20, 8, 25, 80], [12, 2, 30, 40], [5, -3, 25, 22],
  ]),
  // Tehran
  central: normals([
    [8, -1, 35, 30], [11, 1, 33, 45], [16, 6, 40, 80], [23, 11, 30, 120], [29, 17, 15, 170], [35, 22, 3, 210],
    [37, 25, 3, 230], [36, 24, 1, 210], [32, 20, 1, 160], [24, 13, 12, 100], [16, 6, 28, 50], [10, 1, 30, 30],
  ]),
  // Kerman
  deserts: normals([
    [12, -3, 25, 45], [15, 0, 25, 60], [20, 4, 25, 100], [26, 9, 15, 140], [31, 13, 5, 190], [36, 17, 0, 230],
    [37, 19, 1, 240], [36, 17, 0, 220], [32, 12, 0, 170], [27, 7, 2, 120], [20, 2, 6, 70], [14, -1, 18, 45],
  ]),
  // Ahvaz
  khuzestan: normals([
    [18, 7, 40, 50], [21, 9, 25, 70], [26, 12, 25, 110], [33, 17, 15, 160], [41, 23, 4, 230], [46, 27, 0, 290],
    [47, 29, 0, 310], [47, 28, 0, 290], [43, 24, 0, 220], [36, 19, 4, 150], [26, 13, 30, 80], [20, 9, 45, 50],
  ]),
  // Bandar Abbas
  gulf: normals([
    [23, 13, 35, 75], [24, 15, 35, 85], [27, 18, 20, 120], [31, 21, 5, 155], [36, 25, 1, 195], [37, 28, 0, 200],
    [38, 30, 3, 200], [38, 30, 2, 195], [37, 28, 0, 175], [34, 24, 1, 145], [29, 19, 10, 100], [25, 15, 30, 80],
  ]),
};
