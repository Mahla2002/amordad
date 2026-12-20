import type { Feature, Polygon } from "geojson";
import { makeProjection, plantArea, EFFECTIVE_RAIN, canopyArea } from "./blueprint";
import { growingMonths } from "./calendar";
import { ageForHeight, sizeAt } from "./forecast";
import { deriveConditions, rankSpecies, waterKnown, type SiteConditions } from "./recommend";
import type { ExistingPlant, SiteAssessment, Species, SpeciesScore } from "./types";
import { efficiencyOf, monthlySupply, tankCapacity, waterBalance } from "./water";

/**
 * Land analysis: everything the planner knows about a plot before anyone chooses a purpose or a design.
 * It runs once per plot and water setup; design changes never repeat it.
 */

type XY = [number, number];

export type PlantCategory = "tree" | "shrub" | "groundcover" | "vegetable" | "fieldCrop";
export const PLANT_CATEGORIES: PlantCategory[] = ["tree", "shrub", "groundcover", "vegetable", "fieldCrop"];
const FIELD_CROPS = new Set(["triticum-aestivum", "hordeum-vulgare", "medicago-sativa", "cicer-arietinum", "oryza-sativa", "crocus-sativus"]);

export function categoryOf(s: Species): PlantCategory {
  if (s.form === "crop") return FIELD_CROPS.has(s.id) ? "fieldCrop" : "vegetable";
  return s.form;
}

/** Canopy-cover targets: a meaningful minimum, the 3-30-300 rule's 30%, and the ~40% where cooling rises steeply. */
export const COVER_TARGETS = { minimum: 0.15, balanced: 0.3, cooling: 0.4 } as const;

export interface Shape {
  areaM2: number;
  perimeterM: number;
  /** Sides of the smallest rotated rectangle around the plot. */
  lengthM: number;
  widthM: number;
  /** Direction of the long side, degrees clockwise from north (0–180). */
  bearingDeg: number;
  /** Area / area of a circle with the same perimeter (1 = circle, lower = long or irregular). */
  compactness: number;
}

export interface SunInfo {
  latitude: number;
  /** Noon sun height above the horizon at the solstices, degrees. */
  summerNoonDeg: number;
  winterNoonDeg: number;
  summerDayH: number;
  winterDayH: number;
  /** Winter-noon shadow length of a 6 m tree. */
  winterShadowM: number;
  summerShadowM: number;
  /** Ground already shaded by existing trees at noon in summer (crown area), m² and share of the plot. */
  existingShadeM2: number;
  existingShadePct: number;
}

export type Rating = "low" | "medium" | "high";
export type Drainage = "poor" | "moderate" | "good" | "excessive";

export interface SoilAnalysis {
  texture: SiteConditions["texture"];
  ph: number | null;
  phClass: "acid" | "neutral" | "alkaline" | "strongAlkaline" | null;
  wrb: string | null;
  fertility: Rating;
  fertilityWhy: string[];
  drainage: Drainage;
  drainageWhy: string[];
  depthCm: number;
}

export interface ClimateAnalysis {
  annualRainMm: number;
  annualEt0Mm: number;
  aridity: number;
  aridityClass: "hyperArid" | "arid" | "semiArid" | "dryHumid" | "humid";
  hottestMaxC: number;
  coldestMinC: number;
  extremeMinC: number;
  extremeMaxC: number;
  /** Months with average lows below 0 °C (frost every year) and below 4 °C (frost possible). */
  frostMonths: number[];
  frostRiskMonths: number[];
  /** Months with mean temperature of at least 10 °C. */
  growingMonths: number[];
  /** Months with average highs of 35 °C or more. */
  heatMonths: number[];
  /** Rain minus reference evapotranspiration per month (mm); negative = water deficit. */
  monthlyBalanceMm: number[];
}

export interface WaterAnalysis {
  known: boolean;
  rainOnly: boolean;
  supplyM3: number[];
  annualM3: number;
  tankM3: number;
  /** Month with the least water compared with what trees need (1–12), or null if water is unknown. */
  tightMonth: number | null;
}

export interface SpeciesCapacity {
  speciesId: string;
  /** Litres per plant per year at maturity, gross (after irrigation losses). */
  litresPerYear: number;
  /** Litres per plant in the peak month. */
  peakLitres: number;
  peakMonth: number;
  /** Most plants of this species alone that the water can sustain (null when water is unknown). */
  maxByWater: number | null;
  maxBySpace: number;
  /** Plants for the balanced 30% cover. */
  forBalanced: number;
}

export interface MixCapacity {
  id: "waterWise" | "balanced" | "productive" | "shade";
  speciesIds: string[];
  /** Trees and shrubs in the mix at the recommended cover, capped by water. */
  plants: number;
  coverPct: number;
  annualM3: number;
  peakM3: number;
  peakMonth: number;
  fits: boolean | null;
}

export interface Capacity {
  /** For the average suitable tree. */
  meanCanopyM2: number;
  /** Most trees the plot can hold (space) and the water can sustain (null when water is unknown). */
  maxBySpace: number;
  maxByWater: number | null;
  maxSustainable: number;
  /** Trees for 15% (minimum meaningful), 30% (balanced) and 40% (strong cooling) canopy cover. */
  minimum: number;
  balanced: number;
  cooling: number;
  /** Which of the targets the water can support. */
  waterAllows: "none" | "minimum" | "balanced" | "cooling" | "unknown";
  perSpecies: SpeciesCapacity[];
  mixes: MixCapacity[];
  /** Area that can be watered as vegetable or crop beds (m²) after the balanced tree cover, by water. */
  bedsM2: number | null;
}

export interface SuitablePlant {
  score: SpeciesScore;
  category: PlantCategory;
  /** 0–100 relative to the best plant for this plot. */
  compatibility: number;
}

export interface LandAnalysis {
  shape: Shape;
  climate: ClimateAnalysis;
  soil: SoilAnalysis;
  sun: SunInfo;
  water: WaterAnalysis;
  capacity: Capacity;
  suitable: SuitablePlant[];
  unsuitable: SuitablePlant[];
  /** Short findings: opportunities and limits, as translation keys with values. */
  findings: { kind: "limit" | "opportunity"; key: string; value?: number | string }[];
  conditions: SiteConditions;
}

// ---------------------------------------------------------------------------------------------------------------
// Geometry

export function plotRing(site: SiteAssessment): XY[] {
  const proj = makeProjection(site.centroid);
  return (site.boundary as Feature<Polygon>).geometry.coordinates[0].map((p) => proj.toXY(p as XY));
}

function convexHull(pts: XY[]): XY[] {
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return p;
  const cross = (o: XY, a: XY, b: XY) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower: XY[] = [];
  for (const q of p) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], q) <= 0) lower.pop();
    lower.push(q);
  }
  const upper: XY[] = [];
  for (const q of [...p].reverse()) {
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], q) <= 0) upper.pop();
    upper.push(q);
  }
  return [...lower.slice(0, -1), ...upper.slice(0, -1)];
}

/** Smallest rotated bounding rectangle (rotating calipers over hull edges). */
export function shapeOf(ring: XY[], areaM2: number): Shape {
  let perimeterM = 0;
  for (let i = 0; i < ring.length - 1; i++) perimeterM += Math.hypot(ring[i + 1][0] - ring[i][0], ring[i + 1][1] - ring[i][1]);
  const hull = convexHull(ring.slice(0, -1));
  let best = { area: Infinity, l: 0, w: 0, angle: 0 };
  for (let i = 0; i < hull.length; i++) {
    const a = hull[i];
    const b = hull[(i + 1) % hull.length];
    const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const c = Math.cos(-ang);
    const s = Math.sin(-ang);
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const [x, y] of hull) {
      const rx = x * c - y * s;
      const ry = x * s + y * c;
      minX = Math.min(minX, rx);
      maxX = Math.max(maxX, rx);
      minY = Math.min(minY, ry);
      maxY = Math.max(maxY, ry);
    }
    const w = maxX - minX;
    const h = maxY - minY;
    if (w * h < best.area) best = { area: w * h, l: Math.max(w, h), w: Math.min(w, h), angle: w >= h ? ang : ang + Math.PI / 2 };
  }
  // Angle from east counter-clockwise → bearing from north clockwise, folded to 0–180.
  let bearingDeg = (90 - (best.angle * 180) / Math.PI) % 180;
  if (bearingDeg < 0) bearingDeg += 180;
  return {
    areaM2,
    perimeterM: Math.round(perimeterM),
    lengthM: Math.round(best.l * 10) / 10,
    widthM: Math.round(best.w * 10) / 10,
    bearingDeg: Math.round(bearingDeg),
    compactness: perimeterM > 0 ? Math.round(((4 * Math.PI * areaM2) / perimeterM ** 2) * 100) / 100 : 0,
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Climate, soil, sun

const mean = (m: { meanMaxTempC: number; meanMinTempC: number }) => (m.meanMaxTempC + m.meanMinTempC) / 2;

export function analyseClimate(site: SiteAssessment, cond: SiteConditions): ClimateAnalysis {
  const c = site.climate;
  const ai = cond.aridityIndex;
  return {
    annualRainMm: Math.round(cond.annualPrecipMm),
    annualEt0Mm: Math.round(cond.annualEt0Mm),
    aridity: Math.round(ai * 100) / 100,
    aridityClass: ai < 0.05 ? "hyperArid" : ai < 0.2 ? "arid" : ai < 0.5 ? "semiArid" : ai < 0.65 ? "dryHumid" : "humid",
    hottestMaxC: cond.hottestMaxC,
    coldestMinC: cond.coldestMinC,
    extremeMinC: cond.extremeMinC,
    extremeMaxC: cond.extremeMaxC,
    frostMonths: c.filter((m) => m.meanMinTempC < 0).map((m) => m.month),
    frostRiskMonths: c.filter((m) => m.meanMinTempC < 4).map((m) => m.month),
    growingMonths: c.filter((m) => mean(m) >= 10).map((m) => m.month),
    heatMonths: c.filter((m) => m.meanMaxTempC >= 35).map((m) => m.month),
    monthlyBalanceMm: c.map((m) => Math.round(m.precipitationMm - m.et0Mm)),
  };
}

/** Typical natural fertility of WRB reference soil groups found in Iran. */
const WRB_FERTILITY: Record<string, Rating> = {
  calcisols: "low",
  gypsisols: "low",
  solonchaks: "low",
  arenosols: "low",
  leptosols: "low",
  regosols: "low",
  cambisols: "medium",
  fluvisols: "high",
  kastanozems: "high",
  chernozems: "high",
  phaeozems: "high",
  luvisols: "medium",
  vertisols: "medium",
  gleysols: "medium",
  solonetz: "low",
};
const WRB_DRAINAGE: Record<string, Drainage> = {
  gleysols: "poor",
  vertisols: "poor",
  solonetz: "poor",
  solonchaks: "moderate",
  arenosols: "excessive",
  leptosols: "excessive",
};

export function analyseSoil(site: SiteAssessment, cond: SiteConditions): SoilAnalysis {
  const { ph, clayPct, sandPct, wrbClass } = site.soil;
  const wrb = wrbClass ? wrbClass.toLowerCase() : null;
  const fertilityWhy: string[] = [];
  let f = 1;
  if (wrb && WRB_FERTILITY[wrb]) {
    f += WRB_FERTILITY[wrb] === "high" ? 1 : WRB_FERTILITY[wrb] === "low" ? -1 : 0;
    fertilityWhy.push(`wrb.${WRB_FERTILITY[wrb]}`);
  }
  if (cond.texture === "sandy") {
    f -= 1;
    fertilityWhy.push("sandy");
  } else if (cond.texture === "loamy") fertilityWhy.push("loamy");
  if (ph != null && ph > 8.2) {
    f -= 0.5;
    fertilityWhy.push("alkaline");
  }
  if (site.answers.salinity !== "no") {
    f -= site.answers.salinity === "high" ? 1 : 0.5;
    fertilityWhy.push("saline");
  }
  if (site.answers.soilDepth === "shallow") {
    f -= 0.5;
    fertilityWhy.push("shallow");
  }
  const fertility: Rating = f >= 1.5 ? "high" : f >= 0.5 ? "medium" : "low";

  const drainageWhy: string[] = [];
  let drainage: Drainage = "good";
  if (cond.texture === "clayey" || (clayPct ?? 0) >= 40) {
    drainage = "poor";
    drainageWhy.push("clay");
  } else if (cond.texture === "sandy" || (sandPct ?? 0) >= 70) {
    drainage = "excessive";
    drainageWhy.push("sand");
  } else if ((clayPct ?? 0) >= 30) {
    drainage = "moderate";
    drainageWhy.push("clayLoam");
  }
  if (wrb && WRB_DRAINAGE[wrb] && WRB_DRAINAGE[wrb] !== drainage) {
    drainage = WRB_DRAINAGE[wrb];
    drainageWhy.push(`wrb.${drainage}`);
  }
  if (site.answers.soilDepth === "shallow" && drainage === "good") {
    drainage = "moderate";
    drainageWhy.push("shallow");
  }
  return {
    texture: cond.texture,
    ph,
    phClass: ph == null ? null : ph < 6.5 ? "acid" : ph <= 7.5 ? "neutral" : ph <= 8.3 ? "alkaline" : "strongAlkaline",
    wrb: wrbClass,
    fertility,
    fertilityWhy,
    drainage,
    drainageWhy,
    depthCm: cond.soilDepthCm,
  };
}

const dayLength = (latDeg: number, declDeg: number) => {
  const x = -Math.tan((latDeg * Math.PI) / 180) * Math.tan((declDeg * Math.PI) / 180);
  return (24 / Math.PI) * Math.acos(Math.max(-1, Math.min(1, x)));
};

export function analyseSun(site: SiteAssessment, existing: ExistingPlant[], speciesById: Map<string, Species>): SunInfo {
  const lat = site.centroid[1];
  const summer = 90 - Math.abs(lat - 23.44);
  const winter = 90 - Math.abs(lat + 23.44);
  const shadow = (alt: number) => Math.round((6 / Math.tan((Math.max(alt, 2) * Math.PI) / 180)) * 10) / 10;
  const shade = existing.reduce((sum, e) => {
    const s = speciesById.get(e.speciesId);
    if (!s) return sum;
    const crown = sizeAt(s, ageForHeight(s, e.heightM)).canopyM;
    return sum + Math.PI * (crown / 2) ** 2;
  }, 0);
  return {
    latitude: Math.round(lat * 100) / 100,
    summerNoonDeg: Math.round(summer),
    winterNoonDeg: Math.round(winter),
    summerDayH: Math.round(dayLength(lat, 23.44) * 10) / 10,
    winterDayH: Math.round(dayLength(lat, -23.44) * 10) / 10,
    winterShadowM: shadow(winter),
    summerShadowM: shadow(summer),
    existingShadeM2: Math.round(shade),
    existingShadePct: site.areaM2 ? Math.min(100, Math.round((shade / site.areaM2) * 100)) : 0,
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Water and capacity

/** Gross monthly water (m³) for one mature plant of a species, zero outside its growing months. */
export function plantMonthlyM3(s: Species, site: SiteAssessment): number[] {
  const grow = new Set(growingMonths(s, site.climate));
  const eff = efficiencyOf(s);
  return site.climate.map((m) => {
    if (!grow.has(m.month)) return 0;
    const net = Math.max(0, m.et0Mm * s.cropCoefficient - EFFECTIVE_RAIN * m.precipitationMm);
    return (net * plantArea(s)) / 1000 / eff;
  });
}

function sumMonths(list: { s: Species; n: number }[], site: SiteAssessment): number[] {
  const out = Array(12).fill(0) as number[];
  for (const { s, n } of list) {
    const m = plantMonthlyM3(s, site);
    for (let i = 0; i < 12; i++) out[i] += m[i] * n;
  }
  return out;
}

/** Largest k ≥ 0 such that k × demand fits the supply in every month (tanks included). */
export function maxMultiple(demand: number[], site: SiteAssessment, limit = 1e6): number {
  const sources = site.answers.water?.sources ?? [];
  const fits = (k: number) => waterBalance(demand.map((d) => d * k), sources, site.climate).every((b) => b.deficitM3 <= 0.05);
  if (demand.every((d) => d <= 0)) return limit;
  if (!fits(1e-6)) return 0;
  let lo = 0;
  let hi = 1;
  while (fits(hi) && hi < limit) {
    lo = hi;
    hi *= 2;
  }
  hi = Math.min(hi, limit);
  for (let i = 0; i < 40 && hi - lo > 0.01; i++) {
    const mid = (lo + hi) / 2;
    if (fits(mid)) lo = mid;
    else hi = mid;
  }
  return lo;
}

/** Usable share of the plot for crowns: a little is lost to edges and access. */
const PLANTABLE = 0.85;

export function capacityFor(site: SiteAssessment, trees: Species[], shrubs: Species[], beds: Species[]): Capacity {
  const known = waterKnown(site);
  const rainOnly = Boolean(site.answers.water?.rainOnly && !(site.answers.water?.sources.length));
  const pool = trees.length ? trees : shrubs;
  const meanCanopyM2 = pool.length ? pool.reduce((s, x) => s + canopyArea(x), 0) / pool.length : 20;
  const area = site.areaM2;
  // Hexagonal packing of touching crowns covers ~90% of the ground.
  const maxBySpace = Math.max(0, Math.floor((area * PLANTABLE * 0.9) / meanCanopyM2));
  const forCover = (pct: number) => Math.max(1, Math.ceil((area * pct) / meanCanopyM2));

  const perSpecies: SpeciesCapacity[] = [...trees, ...shrubs].map((s) => {
    const m = plantMonthlyM3(s, site);
    const peak = Math.max(...m);
    const k = known && !rainOnly ? Math.floor(maxMultiple(m, site, 1e5)) : null;
    return {
      speciesId: s.id,
      litresPerYear: Math.round(m.reduce((a, b) => a + b, 0) * 1000),
      peakLitres: Math.round(peak * 1000),
      peakMonth: m.indexOf(peak) + 1,
      maxByWater: rainOnly ? (s.irrigation.includes("rainfed") ? null : 0) : k,
      maxBySpace: Math.max(0, Math.floor((area * PLANTABLE * 0.9) / canopyArea(s))),
      forBalanced: Math.max(1, Math.ceil((area * COVER_TARGETS.balanced) / canopyArea(s))),
    };
  });

  // An "average tree" for the headline numbers: equal numbers of each suitable tree.
  const avgMonthly = sumMonths(pool.map((s) => ({ s, n: 1 / Math.max(1, pool.length) })), site);
  let maxByWater: number | null = null;
  if (known) {
    if (rainOnly) maxByWater = pool.every((s) => s.irrigation.includes("rainfed")) ? maxBySpace : 0;
    else maxByWater = Math.floor(maxMultiple(avgMonthly, site, 1e6));
  }
  const maxSustainable = maxByWater == null ? maxBySpace : Math.min(maxBySpace, maxByWater);
  const minimum = forCover(COVER_TARGETS.minimum);
  const balanced = forCover(COVER_TARGETS.balanced);
  const cooling = forCover(COVER_TARGETS.cooling);
  const waterAllows: Capacity["waterAllows"] =
    maxByWater == null
      ? "unknown"
      : maxByWater >= cooling
        ? "cooling"
        : maxByWater >= balanced
          ? "balanced"
          : maxByWater >= minimum
            ? "minimum"
            : "none";

  const water = (id: Species) => ({ very_low: 0, low: 1, medium: 2, high: 3 })[id.waterNeed];
  const shadeRank = (s: Species) => ({ low: 0, medium: 1, high: 2 })[s.shadeValue];
  const pick = (list: Species[], n: number) => list.slice(0, Math.max(1, Math.min(n, list.length)));
  const mixDefs: { id: MixCapacity["id"]; list: Species[] }[] = [
    { id: "waterWise", list: pick([...pool].sort((a, b) => water(a) - water(b)), 3) },
    { id: "balanced", list: pick(pool, 4) },
    { id: "productive", list: pick(pool.filter((s) => s.crop), 4) },
    { id: "shade", list: pick([...pool].sort((a, b) => shadeRank(b) - shadeRank(a) || b.canopyDiameterM - a.canopyDiameterM), 3) },
  ];
  const mixes: MixCapacity[] = mixDefs
    .filter((d) => d.list.length && (d.id !== "productive" || pool.some((s) => s.crop)))
    .map(({ id, list }) => {
      const canopy = list.reduce((s, x) => s + canopyArea(x), 0) / list.length;
      const want = Math.max(1, Math.ceil((area * COVER_TARGETS.balanced) / canopy));
      const unit = sumMonths(list.map((s) => ({ s, n: 1 / list.length })), site);
      const cap = known && !rainOnly ? Math.floor(maxMultiple(unit, site, 1e6)) : null;
      const plants = cap == null ? want : Math.min(want, cap);
      const monthly = unit.map((v) => v * plants);
      const peak = Math.max(...monthly);
      return {
        id,
        speciesIds: list.map((s) => s.id),
        plants,
        coverPct: Math.round(((plants * canopy) / area) * 100),
        annualM3: Math.round(monthly.reduce((a, b) => a + b, 0)),
        peakM3: Math.round(peak * 10) / 10,
        peakMonth: monthly.indexOf(peak) + 1,
        fits: cap == null ? (rainOnly ? list.every((s) => s.irrigation.includes("rainfed")) : null) : cap >= want,
      };
    });

  // Beds: what water is left after balanced cover with the balanced mix, per m² of a typical vegetable bed.
  let bedsM2: number | null = null;
  if (known && !rainOnly && beds.length) {
    const treeDemand = avgMonthly.map((v) => v * Math.min(balanced, maxSustainable));
    const supply = monthlySupply(site.answers.water!.sources, site.climate).map((v, i) => Math.max(0, v - treeDemand[i]));
    const bedPerM2 = sumMonths(beds.map((s) => ({ s, n: 1 / plantArea(s) / beds.length })), site);
    let k = Infinity;
    for (let i = 0; i < 12; i++) if (bedPerM2[i] > 0) k = Math.min(k, supply[i] / bedPerM2[i]);
    bedsM2 = Number.isFinite(k) ? Math.max(0, Math.round(Math.min(k, area * 0.5))) : Math.round(area * 0.5);
  }

  return {
    meanCanopyM2: Math.round(meanCanopyM2 * 10) / 10,
    maxBySpace,
    maxByWater,
    maxSustainable,
    minimum,
    balanced,
    cooling,
    waterAllows,
    perSpecies,
    mixes,
    bedsM2,
  };
}

// ---------------------------------------------------------------------------------------------------------------

export function analyseLand(site: SiteAssessment, existing: ExistingPlant[], all: Species[], speciesById: Map<string, Species>): LandAnalysis {
  // Suitability is judged on the land alone: neutral goals, no purpose yet.
  const neutral: SiteAssessment = { ...site, answers: { ...site.answers, goals: ["greenery"], priorities: [], landUse: undefined } };
  const cond = deriveConditions(neutral);
  const ranked = rankSpecies(all, neutral);
  const ok = ranked.filter((r) => !r.excluded);
  const best = Math.max(1, ...ok.map((r) => r.score));
  const asPlant = (r: SpeciesScore): SuitablePlant => ({
    score: r,
    category: categoryOf(r.species),
    compatibility: r.excluded ? 0 : Math.max(5, Math.min(100, Math.round((r.score / best) * 100))),
  });
  const suitable = ok.map(asPlant);
  const unsuitable = ranked.filter((r) => r.excluded && r.species.plannerEligible).map(asPlant);
  const byCat = (c: PlantCategory, n: number) => suitable.filter((p) => p.category === c).slice(0, n).map((p) => p.score.species);
  const capacity = capacityFor(neutral, byCat("tree", 6), byCat("shrub", 4), [...byCat("vegetable", 3), ...byCat("fieldCrop", 1)]);
  const climate = analyseClimate(site, cond);
  const soil = analyseSoil(site, cond);
  const sun = analyseSun(site, existing, speciesById);
  const known = waterKnown(site);
  const supplyM3 = known ? monthlySupply(site.answers.water!.sources, site.climate) : Array(12).fill(0);
  const shape = shapeOf(plotRing(site), site.areaM2);
  const treeNeed = capacity.perSpecies.length
    ? site.climate.map((m) => Math.max(0, m.et0Mm * 0.5 - EFFECTIVE_RAIN * m.precipitationMm))
    : site.climate.map(() => 0);
  let tightMonth: number | null = null;
  if (known) {
    let worst = Infinity;
    for (let i = 0; i < 12; i++) {
      if (treeNeed[i] <= 0) continue;
      const r = supplyM3[i] / treeNeed[i];
      if (r < worst) {
        worst = r;
        tightMonth = i + 1;
      }
    }
  }

  const findings: LandAnalysis["findings"] = [];
  if (climate.aridityClass === "hyperArid" || climate.aridityClass === "arid") findings.push({ kind: "limit", key: "arid" });
  if (climate.frostMonths.length) findings.push({ kind: "limit", key: "frost", value: climate.frostMonths.length });
  if (climate.heatMonths.length) findings.push({ kind: "limit", key: "heat", value: climate.heatMonths.length });
  if (soil.drainage === "poor") findings.push({ kind: "limit", key: "drainagePoor" });
  if (soil.drainage === "excessive") findings.push({ kind: "limit", key: "drainageFast" });
  if (soil.fertility === "low") findings.push({ kind: "limit", key: "fertilityLow" });
  if (site.answers.salinity !== "no") findings.push({ kind: "limit", key: "saline" });
  if (site.answers.windExposure === "exposed") findings.push({ kind: "limit", key: "wind" });
  if (!known) findings.push({ kind: "limit", key: "waterUnknown" });
  else if (capacity.waterAllows === "none") findings.push({ kind: "limit", key: "waterNone" });
  else if (capacity.waterAllows === "minimum") findings.push({ kind: "limit", key: "waterMinimum" });
  if (capacity.waterAllows === "balanced" || capacity.waterAllows === "cooling") findings.push({ kind: "opportunity", key: "waterGood" });
  if (climate.growingMonths.length >= 8) findings.push({ kind: "opportunity", key: "longSeason", value: climate.growingMonths.length });
  if (soil.fertility === "high") findings.push({ kind: "opportunity", key: "fertile" });
  const natives = suitable.filter((p) => p.score.species.status === "native" && p.score.species.zones.includes(site.zone)).length;
  if (natives >= 8) findings.push({ kind: "opportunity", key: "natives", value: natives });
  if (suitable.some((p) => p.category === "vegetable")) findings.push({ kind: "opportunity", key: "vegetables" });
  if (sun.existingShadePct >= 10) findings.push({ kind: "opportunity", key: "existingShade", value: sun.existingShadePct });

  return {
    shape,
    climate,
    soil,
    sun,
    water: {
      known,
      rainOnly: Boolean(site.answers.water?.rainOnly),
      supplyM3,
      annualM3: Math.round(supplyM3.reduce((a: number, b: number) => a + b, 0)),
      tankM3: tankCapacity(site.answers.water?.sources ?? []),
      tightMonth,
    },
    capacity,
    suitable,
    unsuitable,
    findings,
    conditions: cond,
  };
}
