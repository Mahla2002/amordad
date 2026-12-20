import { crops } from "./data";
import type { CropId, ExistingPlant, PlantPlacement, Species } from "./types";

/**
 * Long-term forecasts. Every quantity is returned as a low / likely / high range.
 *
 * Growth follows the Chapman-Richards curve H(t) = Hmax · (1 − e^(−k·t))^p (Pienaar & Turnbull 1973).
 * k comes from the species' growth-rate class. The range spreads k by ±30% and the maximum by −15%,
 * standing in for site quality and care, because published curves exist for few Iranian species.
 */
export const GROWTH_K = { slow: 0.045, medium: 0.075, fast: 0.12 } as const;
const SHAPE_P = 1.5;
/** Saplings from a nursery are usually about two years old when planted. */
export const NURSERY_AGE = 2;

export type Scenario = "low" | "likely" | "high";
export type Range = Record<Scenario, number>;
const SCENARIOS: Scenario[] = ["low", "likely", "high"];
const K_FACTOR: Range = { low: 0.7, likely: 1, high: 1.3 };
const MAX_FACTOR: Range = { low: 0.85, likely: 1, high: 1 };

function curve(ageYears: number, k: number) {
  return Math.pow(1 - Math.exp(-k * Math.max(0, ageYears)), SHAPE_P);
}

/** Height and canopy diameter of a plant at a given age. Groundcovers reach full size in about three years. */
export function sizeAt(s: Species, ageYears: number, scenario: Scenario = "likely") {
  if (s.form === "groundcover" || s.form === "crop") {
    const f = Math.min(1, ageYears / (s.annual ? 0.5 : 3));
    return { heightM: s.matureHeightM * f, canopyM: s.canopyDiameterM * f };
  }
  const k = GROWTH_K[s.growthRate] * K_FACTOR[scenario];
  const f = curve(ageYears, k) * MAX_FACTOR[scenario];
  // Saplings are never smaller than about 0.5 m.
  return { heightM: Math.max(0.5, s.matureHeightM * f), canopyM: Math.max(0.3, s.canopyDiameterM * f) };
}

/** Age at which a species reaches a measured height on the likely curve; used to place existing trees on the curve. */
export function ageForHeight(s: Species, heightM: number): number {
  const ratio = Math.min(0.98, Math.max(0.01, heightM / s.matureHeightM));
  const k = GROWTH_K[s.growthRate];
  return -Math.log(1 - Math.pow(ratio, 1 / SHAPE_P)) / k;
}

/** Air pollution removal per m² of canopy per year: median 10.8 g, range 6.2–23.1 g across 55 US cities (Nowak et al. 2006). */
export const POLLUTION_G_PER_M2: Range = { low: 6.2, likely: 10.8, high: 23.1 };
/** Gross carbon sequestration per m² of tree cover per year: 0.28 kg C on average (Nowak et al. 2013); range is our judgement. */
export const CARBON_KG_PER_M2: Range = { low: 0.2, likely: 0.28, high: 0.36 };
/** Share of the year deciduous plants are in leaf on the Iranian plateau (about seven months). */
const DECIDUOUS_LEAF_FRACTION = 0.6;
/** Canopy cover at which studies find the strongest daytime cooling (Ziter et al. 2019). */
export const COOLING_COVER_THRESHOLD = 40;

export interface PlantInstance {
  id: string;
  species: Species;
  position: [number, number];
  /** Age of the plant in year 0 of the forecast. */
  startAge: number;
  existing: boolean;
  /** Age the person entered for an existing plant, shown in the 3D view. */
  reportedAge?: number;
}

export function instancesFrom(
  placements: PlantPlacement[],
  existing: ExistingPlant[],
  byId: Map<string, Species>,
): PlantInstance[] {
  const out: PlantInstance[] = [];
  for (const p of placements) {
    const s = byId.get(p.speciesId);
    if (s) out.push({ id: p.id, species: s, position: p.position, startAge: NURSERY_AGE, existing: false });
  }
  for (const e of existing) {
    const s = byId.get(e.speciesId);
    if (s)
      out.push({
        id: e.id,
        species: s,
        position: e.position,
        startAge: ageForHeight(s, e.heightM),
        existing: true,
        reportedAge: e.ageYears,
      });
  }
  return out;
}

export interface YearForecast {
  year: number;
  canopyCoverPct: Range;
  canopyAreaM2: Range;
  meanTreeHeightM: Range;
  pollutionKgPerYear: Range;
  carbonKgCO2PerYear: Range;
  /** Harvest in kg per year (per season for annual crops). */
  yields: { crop: CropId; plants: number; kg: Range }[];
}

const r1 = (x: number) => Math.round(x * 10) / 10;

export function forecastYear(
  plants: PlantInstance[],
  groundcover: { species: Species; count: number }[],
  areaM2: number,
  year: number,
  waterShare = 1,
): YearForecast {
  const ranges = {
    canopyCoverPct: {} as Range,
    canopyAreaM2: {} as Range,
    meanTreeHeightM: {} as Range,
    pollutionKgPerYear: {} as Range,
    carbonKgCO2PerYear: {} as Range,
  };
  for (const sc of SCENARIOS) {
    let canopy = 0;
    let leafArea = 0;
    let woodyCanopy = 0;
    let heightSum = 0;
    let trees = 0;
    for (const p of plants) {
      const { heightM, canopyM } = sizeAt(p.species, p.startAge + year, sc);
      const a = Math.PI * (canopyM / 2) ** 2;
      canopy += a;
      woodyCanopy += a;
      leafArea += a * (p.species.leafHabit === "evergreen" ? 1 : DECIDUOUS_LEAF_FRACTION);
      if (p.species.form === "tree") {
        heightSum += heightM;
        trees++;
      }
    }
    for (const g of groundcover) {
      // Annual crops stand only part of the year and are harvested, so they do not count as green cover.
      if (g.species.form === "crop") continue;
      const { canopyM } = sizeAt(g.species, NURSERY_AGE + year - 1, sc);
      canopy += g.count * Math.PI * (canopyM / 2) ** 2;
    }
    // Overlapping crowns: treat cover as a random overlay of discs, 1 − e^(−A/area).
    ranges.canopyCoverPct[sc] = areaM2 ? r1(100 * (1 - Math.exp(-canopy / areaM2))) : 0;
    ranges.canopyAreaM2[sc] = Math.round(canopy);
    ranges.meanTreeHeightM[sc] = trees ? r1(heightSum / trees) : 0;
    // Pollution and carbon scale with the woody canopy in leaf.
    const pollutionRate = POLLUTION_G_PER_M2[sc];
    ranges.pollutionKgPerYear[sc] = r1((leafArea * pollutionRate) / 1000);
    ranges.carbonKgCO2PerYear[sc] = Math.round(woodyCanopy * CARBON_KG_PER_M2[sc] * (44 / 12));
  }
  return { year, ...ranges, yields: yieldsAt(plants, year, groundcover, waterShare) };
}

/**
 * Harvest ranges. Woody plants: kg per plant at full bearing (min / likely / max) scaled by a bearing curve that starts
 * at first bearing and reaches full production at full-bearing age. Annual crops: kg per m² of bed per season, from the
 * first year. When irrigation water covers only part of the demand, every bound is scaled by that share.
 */
export function yieldsAt(plants: PlantInstance[], year: number, beds: { species: Species; count: number }[] = [], waterShare = 1) {
  const out: YearForecast["yields"] = [];
  const byCrop = new Map<CropId, PlantInstance[]>();
  for (const p of plants) {
    if (!p.species.crop) continue;
    byCrop.set(p.species.crop, [...(byCrop.get(p.species.crop) ?? []), p]);
  }
  const w = Math.max(0, Math.min(1, waterShare));
  const bearingAt = (age: number, first: number, full: number) =>
    full <= 0 ? 1 : age < first ? 0 : Math.min(1, 0.1 + (0.9 * (age - first)) / Math.max(1, full - first));
  for (const [crop, list] of byCrop) {
    const c = crops[crop];
    if (!c) continue;
    const kg = { low: 0, likely: 0, high: 0 } as Range;
    for (const p of list) {
      const b = bearingAt(p.startAge + year, c.firstBearing, c.fullBearing) * w;
      kg.low += c.min * b;
      kg.likely += c.likely * b;
      kg.high += c.max * b;
    }
    out.push({ crop, plants: list.length, kg: roundRange(kg) });
  }
  for (const g of beds) {
    const c = g.species.crop ? crops[g.species.crop] : undefined;
    if (!c || !g.count) continue;
    const m2 = c.unit === "m2" ? g.count * g.species.spacingM ** 2 : 0;
    const b = bearingAt(year + 1, c.firstBearing, c.fullBearing) * w;
    const per = c.unit === "m2" ? m2 : g.count;
    out.push({ crop: g.species.crop!, plants: g.count, kg: roundRange({ low: c.min * per * b, likely: c.likely * per * b, high: c.max * per * b }) });
  }
  return out;
}

const roundRange = (r: Range): Range => {
  const f = (x: number) => (x >= 10 ? Math.round(x) : x >= 0.1 ? Math.round(x * 10) / 10 : Math.round(x * 10000) / 10000);
  return { low: f(r.low), likely: f(r.likely), high: f(r.high) };
};

export const MILESTONES = [0, 5, 10, 15, 20, 30, 40, 50];

/** Monthly benefit profile (0–1) for the four seasons: cooling follows sunshine and leaves; pollution capture follows leaves. */
export function seasonalBenefits(plants: PlantInstance[], et0ByMonth: number[]) {
  const seasons = { spring: [2, 3, 4], summer: [5, 6, 7], autumn: [8, 9, 10], winter: [11, 0, 1] } as const;
  const leafOn = (s: Species, m: number) =>
    s.leafHabit === "evergreen" ? 1 : m >= 3 && m <= 9 ? 1 : m === 2 || m === 10 ? 0.5 : 0;
  const cooling: Record<keyof typeof seasons, number> = { spring: 0, summer: 0, autumn: 0, winter: 0 };
  const capture: Record<keyof typeof seasons, number> = { spring: 0, summer: 0, autumn: 0, winter: 0 };
  for (const [season, months] of Object.entries(seasons) as [keyof typeof seasons, readonly number[]][]) {
    for (const m of months) {
      for (const p of plants) {
        const a = p.species.canopyDiameterM ** 2;
        capture[season] += a * leafOn(p.species, m);
        cooling[season] += a * leafOn(p.species, m) * (et0ByMonth[m] ?? 0);
      }
    }
  }
  const norm = (o: Record<string, number>) => {
    const max = Math.max(...Object.values(o), 1e-9);
    return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Math.round((v / max) * 100) / 100])) as typeof o;
  };
  const c = norm(cooling);
  return { cooling: c, capture: norm(capture), best: Object.entries(c).sort((a, b) => b[1] - a[1])[0][0] };
}
