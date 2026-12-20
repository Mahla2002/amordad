import { buildBlueprint, LAYOUTS, plantArea, type LayoutId, type Obstacle, wateringSchedule } from "./blueprint";
import { waterKnown } from "./recommend";
import type { Blueprint, LandUse, Priority, SiteAssessment, Species } from "./types";
import { efficiencyOf, waterBalance } from "./water";

export const LAND_USES: LandUse[] = ["residential", "playground", "hospital", "commercial", "agricultural", "park"];
export const PRIORITIES: Priority[] = [
  "aesthetics",
  "shade",
  "paths",
  "productivity",
  "irrigation",
  "maintenance",
  "recreation",
  "biodiversity",
];

/** How well each layout serves each priority (0 poor … 3 excellent). */
const PRIORITY_FIT: Record<LayoutId, Record<Priority, number>> = {
  natural: { aesthetics: 3, shade: 3, paths: 1, productivity: 1, irrigation: 1, maintenance: 1, recreation: 2, biodiversity: 3 },
  grid: { aesthetics: 1, shade: 1, paths: 2, productivity: 3, irrigation: 3, maintenance: 3, recreation: 0, biodiversity: 0 },
  triangular: { aesthetics: 1, shade: 2, paths: 1, productivity: 3, irrigation: 2, maintenance: 2, recreation: 0, biodiversity: 1 },
  perimeter: { aesthetics: 2, shade: 1, paths: 2, productivity: 1, irrigation: 2, maintenance: 2, recreation: 3, biodiversity: 1 },
  clusters: { aesthetics: 3, shade: 2, paths: 2, productivity: 0, irrigation: 2, maintenance: 1, recreation: 2, biodiversity: 3 },
  avenue: { aesthetics: 2, shade: 2, paths: 3, productivity: 1, irrigation: 3, maintenance: 3, recreation: 1, biodiversity: 1 },
};

/** How well each layout suits each kind of place (0 poor … 3 excellent). */
const LAND_USE_FIT: Record<LayoutId, Record<LandUse, number>> = {
  natural: { residential: 3, playground: 1, hospital: 2, commercial: 1, agricultural: 0, park: 3 },
  grid: { residential: 1, playground: 0, hospital: 0, commercial: 1, agricultural: 3, park: 0 },
  triangular: { residential: 1, playground: 0, hospital: 0, commercial: 0, agricultural: 3, park: 1 },
  perimeter: { residential: 2, playground: 3, hospital: 2, commercial: 2, agricultural: 1, park: 1 },
  clusters: { residential: 2, playground: 2, hospital: 3, commercial: 1, agricultural: 0, park: 3 },
  avenue: { residential: 1, playground: 1, hospital: 3, commercial: 3, agricultural: 1, park: 2 },
};

export interface LayoutOption {
  id: LayoutId;
  /** 0–100. */
  score: number;
  /** Priorities this layout serves well (fit 3), most important first. */
  serves: Priority[];
  /** Priorities this layout serves poorly (fit 0). */
  weak: Priority[];
  landUseFit: number;
  recommended: boolean;
}

/** Ranks the layouts for a land use and ordered priorities (the first priority weighs most). */
export function rankLayouts(landUse: LandUse = "residential", priorities: Priority[] = []): LayoutOption[] {
  const weights = priorities.map((_, i) => Math.max(1, 3 - i * 0.5));
  const maxP = weights.reduce((a, b) => a + b, 0) * 3 || 1;
  const options = LAYOUTS.map((id) => {
    const p = priorities.reduce((s, pr, i) => s + PRIORITY_FIT[id][pr] * weights[i], 0) / maxP;
    const l = LAND_USE_FIT[id][landUse] / 3;
    const score = Math.round(100 * (priorities.length ? 0.55 * p + 0.45 * l : l));
    return {
      id,
      score,
      serves: priorities.filter((pr) => PRIORITY_FIT[id][pr] === 3),
      weak: priorities.filter((pr) => PRIORITY_FIT[id][pr] === 0),
      landUseFit: LAND_USE_FIT[id][landUse],
      recommended: false,
    };
  }).sort((a, b) => b.score - a.score);
  options[0].recommended = true;
  return options;
}

export interface CountSuggestion {
  speciesId: string;
  count: number;
  /** Plants that fit the space in the chosen layout, before any water limit. */
  spaceCount: number;
  limit: "space" | "water" | "bed" | "rainfed";
  spacingM: number;
  /** Bed area for groundcovers and crops, m². */
  bedM2?: number;
}

export interface PlanSuggestion {
  suggestions: CountSuggestion[];
  /** Share of the space-filling plan that the water supply can sustain (1 when water is unknown or ample). */
  waterScale: number;
  /** Month with the tightest water balance, and its supply and full-plan demand in m³. */
  tightMonth: number | null;
  tightSupplyM3: number;
  tightDemandM3: number;
}

/** Gross monthly irrigation demand (m³) of a set of counts, after irrigation-method losses. */
export function monthlyDemand(site: SiteAssessment, species: Species[], counts: Record<string, number>): number[] {
  const sched = wateringSchedule(site.climate, species);
  const rainfedOk = (s: Species) => s.irrigation.includes("rainfed") && site.answers.water?.rainOnly;
  return sched.map((m) =>
    species.reduce(
      (t, s) => t + (rainfedOk(s) ? 0 : ((m.litresPerPlant[s.id] ?? 0) * (counts[s.id] ?? 0)) / 1000 / efficiencyOf(s)),
      0,
    ),
  );
}

/**
 * Suggested plants per species: first as many as fit the chosen layout (trees and shrubs) or the default bed area
 * (groundcovers and crops); then, if the person's water cannot sustain that at maturity in every month, all counts are
 * scaled down by the same share so the plan never needs more water than they have.
 */
export function suggestCounts(
  site: SiteAssessment,
  species: Species[],
  layout: LayoutId,
  obstacles: Obstacle[] = [],
): PlanSuggestion {
  const space = buildBlueprint(site, species, { layout, obstacles });
  const spaceCounts = space.counts;
  let scale = 1;
  let tight: { month: number; supply: number; demand: number } | null = null;
  if (waterKnown(site)) {
    const sources = site.answers.water!.sources;
    const demand = monthlyDemand(site, species, spaceCounts);
    const fits = (k: number) =>
      waterBalance(
        demand.map((d) => d * k),
        sources,
        site.climate,
      ).every((b) => b.deficitM3 <= 0.05);
    if (!fits(1)) {
      let lo = 0;
      let hi = 1;
      for (let i = 0; i < 20; i++) {
        const mid = (lo + hi) / 2;
        if (fits(mid)) lo = mid;
        else hi = mid;
      }
      scale = lo;
    }
    const bal = waterBalance(demand, sources, site.climate);
    const worst = bal.reduce((w, b) => (b.demandM3 > 0 && (b.supplyM3 + b.fromTankM3) / b.demandM3 < w.r ? { r: (b.supplyM3 + b.fromTankM3) / b.demandM3, b } : w), {
      r: Infinity,
      b: null as (typeof bal)[number] | null,
    });
    if (worst.b) tight = { month: worst.b.month, supply: worst.b.supplyM3 + worst.b.fromTankM3, demand: worst.b.demandM3 };
  }
  const rainOnly = Boolean(site.answers.water?.rainOnly);
  const suggestions = species.map((s) => {
    const bed = s.form === "crop" || s.form === "groundcover";
    const n = spaceCounts[s.id] ?? 0;
    const rainfed = rainOnly && s.irrigation.includes("rainfed");
    const count = rainfed ? n : Math.floor(n * scale + 1e-9);
    return {
      speciesId: s.id,
      count,
      spaceCount: n,
      limit: rainfed ? "rainfed" : scale < 1 && count < n ? "water" : bed ? "bed" : "space",
      spacingM: s.spacingM,
      bedM2: bed ? Math.round(count * plantArea(s)) : undefined,
    } as CountSuggestion;
  });
  return {
    suggestions,
    waterScale: scale,
    tightMonth: tight?.month ?? null,
    tightSupplyM3: Math.round(tight?.supply ?? 0),
    tightDemandM3: Math.round(tight?.demand ?? 0),
  };
}

export interface PlanItem {
  speciesId: string;
  /** Null means "use the suggestion". */
  count: number | null;
}

/** Builds the final blueprint for the person's chosen plants, counts and layout. */
export function buildPlan(
  site: SiteAssessment,
  species: Species[],
  items: PlanItem[],
  layout: LayoutId,
  obstacles: Obstacle[] = [],
): { blueprint: Blueprint; suggestion: PlanSuggestion; requested: Record<string, number> } {
  const chosen = species.filter((s) => items.some((i) => i.speciesId === s.id));
  const suggestion = suggestCounts(site, chosen, layout, obstacles);
  const requested: Record<string, number> = {};
  for (const s of chosen) {
    const item = items.find((i) => i.speciesId === s.id)!;
    requested[s.id] = item.count ?? suggestion.suggestions.find((x) => x.speciesId === s.id)!.count;
  }
  const blueprint = buildBlueprint(site, chosen, { layout, obstacles, counts: requested });
  return { blueprint, suggestion, requested };
}

/**
 * Share of a plan's water need that the person's sources can meet in the tightest month (1 when water is unknown or
 * sufficient), with that month and the shortfall in m³.
 */
export function waterShareFor(site: SiteAssessment, species: Species[], counts: Record<string, number>) {
  if (!waterKnown(site)) return { share: 1, month: null as number | null, shortM3: 0 };
  const demand = monthlyDemand(site, species, counts);
  const bal = waterBalance(demand, site.answers.water!.sources, site.climate);
  let share = 1;
  let month: number | null = null;
  let shortM3 = 0;
  for (const b of bal) {
    if (b.demandM3 <= 0) continue;
    const r = Math.min(1, (b.supplyM3 + b.fromTankM3) / b.demandM3);
    if (r < share) {
      share = r;
      month = b.month;
      shortM3 = b.deficitM3;
    }
  }
  return { share, month, shortM3 };
}
