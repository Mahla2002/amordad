import type { SiteAssessment, Species, SpeciesScore, Tolerance } from "./types";

const SOIL_DEPTH_CM = { shallow: 40, medium: 80, deep: 150 } as const;
const WATER_POINTS = { very_low: 30, low: 22, medium: 10, high: 0 } as const;
const SHADE_POINTS = { low: 0, medium: 10, high: 20 } as const;
const LEVEL: Record<Tolerance, number> = { low: 0, medium: 1, high: 2 };

export interface SiteConditions {
  hottestMaxC: number;
  coldestMinC: number;
  annualPrecipMm: number;
  annualEt0Mm: number;
  /** Precipitation divided by reference evapotranspiration (UNEP aridity index). */
  aridityIndex: number;
  soilDepthCm: number;
  sandy: boolean;
}

export function deriveConditions(site: SiteAssessment): SiteConditions {
  const c = site.climate;
  const annualPrecipMm = c.reduce((s, m) => s + m.precipitationMm, 0);
  const annualEt0Mm = c.reduce((s, m) => s + m.et0Mm, 0);
  return {
    hottestMaxC: Math.max(...c.map((m) => m.meanMaxTempC)),
    coldestMinC: Math.min(...c.map((m) => m.meanMinTempC)),
    annualPrecipMm,
    annualEt0Mm,
    aridityIndex: annualEt0Mm > 0 ? annualPrecipMm / annualEt0Mm : 1,
    soilDepthCm: SOIL_DEPTH_CM[site.answers.soilDepth],
    sandy: (site.soil.sandPct ?? 0) >= 70,
  };
}

/** Required tolerance level (0 low, 1 medium, 2 high) for a stress. Species below it are excluded; one step above it is penalised. */
function requirement(stress: "none" | "moderate" | "severe"): number {
  return stress === "severe" ? 2 : stress === "moderate" ? 1 : 0;
}

export function scoreSpecies(species: Species, site: SiteAssessment, cond = deriveConditions(site)): SpeciesScore {
  const reasons: SpeciesScore["reasons"] = [];
  let score = 50;
  let excluded = false;

  const check = (have: Tolerance, need: number, key: string) => {
    const gap = need - LEVEL[have];
    if (gap >= 2 || (need === 2 && gap >= 1 && key !== "heat")) {
      excluded = true;
      reasons.push({ key: `${key}.fail` });
    } else if (gap === 1) {
      score -= 15;
      reasons.push({ key: `${key}.weak` });
    } else if (need > 0) {
      score += 5;
      reasons.push({ key: `${key}.ok` });
    }
  };

  const heat = cond.hottestMaxC >= 35 ? "severe" : cond.hottestMaxC >= 30 ? "moderate" : "none";
  check(species.heatTolerance, requirement(heat), "heat");

  const frost = cond.coldestMinC <= -5 ? "severe" : cond.coldestMinC <= 0 ? "moderate" : "none";
  check(species.frostTolerance, requirement(frost), "frost");

  const salt = site.answers.salinity === "high" ? "severe" : site.answers.salinity === "some" ? "moderate" : "none";
  check(species.salinityTolerance, requirement(salt), "salinity");

  const wind =
    site.answers.windExposure === "exposed" ? "severe" : site.answers.windExposure === "moderate" ? "moderate" : "none";
  check(species.windTolerance, requirement(wind), "wind");

  if (species.minSoilDepthCm > cond.soilDepthCm) {
    excluded = true;
    reasons.push({ key: "soil.fail", value: species.minSoilDepthCm });
  }

  const waterWeight = site.answers.goal === "water" ? 2 : 1;
  score += WATER_POINTS[species.waterNeed] * waterWeight;
  reasons.push({ key: `water.${species.waterNeed}` });
  if (species.waterNeed === "high") {
    if (cond.aridityIndex < 0.2) {
      excluded = true;
      reasons.push({ key: "water.tooArid" });
    } else {
      score -= 25;
    }
  }
  if (cond.sandy && species.waterNeed === "very_low") {
    score += 5;
    reasons.push({ key: "soil.sandy" });
  }

  const shadeWeight = site.answers.goal === "shade" ? 1.5 : 0.5;
  score += SHADE_POINTS[species.shadeValue] * shadeWeight;
  if (species.shadeValue === "high") reasons.push({ key: "shade.high" });

  // Best possible: base + four passed checks + top water and shade points + sandy bonus.
  const best = 50 + 4 * 5 + WATER_POINTS.very_low * waterWeight + SHADE_POINTS.high * shadeWeight + 5;
  return { species, score: Math.max(0, Math.min(100, Math.round((score / best) * 100))), reasons, excluded };
}

export function rankSpecies(species: Species[], site: SiteAssessment): SpeciesScore[] {
  const cond = deriveConditions(site);
  return species
    .map((s) => scoreSpecies(s, site, cond))
    .sort((a, b) => Number(a.excluded) - Number(b.excluded) || b.score - a.score);
}

/** Picks a small, diverse palette: the best few trees, shrubs and groundcovers that passed every hard constraint. */
export function choosePalette(ranked: SpeciesScore[], max = { tree: 3, shrub: 3, groundcover: 2 }): SpeciesScore[] {
  const counts = { tree: 0, shrub: 0, groundcover: 0 };
  return ranked.filter((r) => {
    if (r.excluded || counts[r.species.form] >= max[r.species.form]) return false;
    counts[r.species.form]++;
    return true;
  });
}
