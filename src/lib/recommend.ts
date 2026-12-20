import { plantingMonths } from "./calendar";
import type { SiteAssessment, SoilTexture, Species, SpeciesScore, Tolerance } from "./types";
import { monthlySupply } from "./water";

const SOIL_DEPTH_CM = { shallow: 40, medium: 80, deep: 150 } as const;
const WATER_POINTS = { very_low: 30, low: 22, medium: 10, high: 0 } as const;
const SHADE_POINTS = { low: 0, medium: 10, high: 20 } as const;
const LEVEL: Record<Tolerance, number> = { low: 0, medium: 1, high: 2 };

export interface SiteConditions {
  hottestMaxC: number;
  coldestMinC: number;
  /** Lowest temperature on record, or an estimate from the coldest month when unknown. */
  extremeMinC: number;
  extremeMaxC: number;
  annualPrecipMm: number;
  annualEt0Mm: number;
  /** Precipitation divided by reference evapotranspiration (UNEP aridity index). */
  aridityIndex: number;
  soilDepthCm: number;
  texture: SoilTexture | null;
  /** Irrigation water per month (m³) when the person described their sources; null when unknown. */
  supplyM3: number[] | null;
}

export function deriveConditions(site: SiteAssessment): SiteConditions {
  const c = site.climate;
  const annualPrecipMm = c.reduce((s, m) => s + m.precipitationMm, 0);
  const annualEt0Mm = c.reduce((s, m) => s + m.et0Mm, 0);
  const coldestMinC = Math.min(...c.map((m) => m.meanMinTempC));
  const hottestMaxC = Math.max(...c.map((m) => m.meanMaxTempC));
  const { clayPct, sandPct } = site.soil;
  const texture: SoilTexture | null =
    sandPct == null || clayPct == null ? null : sandPct >= 70 ? "sandy" : clayPct >= 40 ? "clayey" : "loamy";
  return {
    hottestMaxC,
    coldestMinC,
    // Typical record lows in Iran sit 8–12 °C below the coldest month's mean minimum.
    extremeMinC: site.absoluteMinC ?? coldestMinC - 10,
    extremeMaxC: site.absoluteMaxC ?? hottestMaxC + 5,
    annualPrecipMm,
    annualEt0Mm,
    aridityIndex: annualEt0Mm > 0 ? annualPrecipMm / annualEt0Mm : 1,
    soilDepthCm: SOIL_DEPTH_CM[site.answers.soilDepth],
    texture,
    supplyM3: waterKnown(site) ? monthlySupply(site.answers.water!.sources, c) : null,
  };
}

export const waterKnown = (site: SiteAssessment) =>
  Boolean(site.answers.water && (site.answers.water.rainOnly || site.answers.water.sources.length));

/**
 * Share of a species' peak-month need that the site's water could meet if it were planted at a typical cover
 * (35% of the site for woody plants, 10% for crops). Null when water is unknown.
 */
export function waterCoverage(species: Species, site: SiteAssessment, cond = deriveConditions(site)): number | null {
  if (!cond.supplyM3) return null;
  let worst = Infinity;
  for (const m of site.climate) {
    const net = Math.max(0, m.et0Mm * species.cropCoefficient - 0.7 * m.precipitationMm) / 1000;
    if (net <= 0) continue;
    const need = (net * site.areaM2 * (species.form === "crop" ? 0.1 : 0.35)) / 0.9;
    worst = Math.min(worst, cond.supplyM3[m.month - 1] / need);
  }
  return Number.isFinite(worst) ? worst : 1;
}

/** Required tolerance level (0 low, 1 medium, 2 high) for a stress. */
const need = (stress: "none" | "moderate" | "severe") => (stress === "severe" ? 2 : stress === "moderate" ? 1 : 0);

export function scoreSpecies(species: Species, site: SiteAssessment, cond = deriveConditions(site)): SpeciesScore {
  const reasons: SpeciesScore["reasons"] = [];
  const goals = site.answers.goals;
  let score = 50;
  let excluded = false;
  const fail = (key: string, value?: string | number) => {
    excluded = true;
    reasons.push({ key, value });
  };

  if (!species.plannerEligible) fail("habitat.special");

  // Annual crops dodge winter and peak heat by their sowing date: they need a growing window instead.
  const annual = species.annual;
  if (annual && !plantingMonths(species, site.climate).length) fail("season.none");
  else if (annual) reasons.push({ key: "season.ok" });

  // Cold: compare hardiness with the lowest temperature on record.
  const coldMargin = annual ? 99 : cond.extremeMinC - species.minTempC;
  if (annual) {
    // handled above
  } else if (coldMargin < -2) fail("frost.fail", species.minTempC);
  else if (coldMargin < 2) {
    score -= 15;
    reasons.push({ key: "frost.weak", value: species.minTempC });
  } else reasons.push({ key: "frost.ok" });

  // Heat.
  const heat = cond.extremeMaxC >= 44 || cond.hottestMaxC >= 38 ? "severe" : cond.hottestMaxC >= 32 ? "moderate" : "none";
  const heatGap = annual ? 0 : need(heat) - LEVEL[species.heatTolerance];
  if (heatGap >= 2) fail("heat.fail");
  else if (heatGap === 1) {
    score -= 15;
    reasons.push({ key: "heat.weak" });
  } else if (heat !== "none") reasons.push({ key: "heat.ok" });

  // Stresses the person reports.
  const salt = site.answers.salinity === "high" ? "severe" : site.answers.salinity === "some" ? "moderate" : "none";
  const saltGap = need(salt) - LEVEL[species.salinityTolerance];
  if (saltGap >= 1 && salt === "severe") fail("salinity.fail");
  else if (saltGap >= 1) {
    score -= 15;
    reasons.push({ key: "salinity.weak" });
  } else if (salt !== "none") reasons.push({ key: "salinity.ok" });

  const wind =
    site.answers.windExposure === "exposed" ? "severe" : site.answers.windExposure === "moderate" ? "moderate" : "none";
  const windGap = need(wind) - LEVEL[species.windTolerance];
  if (windGap >= 2) fail("wind.fail");
  else if (windGap === 1) {
    score -= 10;
    reasons.push({ key: "wind.weak" });
  }

  // Soil.
  if (species.minSoilDepthCm > cond.soilDepthCm) fail("soil.depth", species.minSoilDepthCm);
  const ph = site.soil.ph;
  if (ph != null) {
    const [lo, hi] = species.phRange;
    const off = ph < lo ? lo - ph : ph > hi ? ph - hi : 0;
    if (off > 0.8) fail("soil.ph", ph);
    else if (off > 0.3) {
      score -= 10;
      reasons.push({ key: "soil.phWeak", value: ph });
    }
  }
  if (cond.texture) {
    if (species.soilTextures.includes(cond.texture)) {
      score += 5;
      reasons.push({ key: `soil.texture.${cond.texture}` });
    } else score -= 8;
  }

  // Water.
  const waterWeight = goals.includes("water") ? 2 : 1;
  score += WATER_POINTS[species.waterNeed] * waterWeight;
  reasons.push({ key: `water.${species.waterNeed}` });
  if (species.waterNeed === "high" && !cond.supplyM3) {
    if (cond.aridityIndex < 0.2) fail("water.tooArid");
    else if (cond.aridityIndex < 0.5) score -= 25;
  }
  // The person's own water supply, when known.
  const rainfedOk = species.irrigation.includes("rainfed") && (cond.aridityIndex >= 0.25 || species.waterNeed === "very_low");
  if (cond.supplyM3) {
    const total = cond.supplyM3.reduce((a, b) => a + b, 0);
    if (total <= 0) {
      if (rainfedOk) reasons.push({ key: "water.rainfedOk" });
      else fail("water.rainOnly");
    } else {
      const cov = waterCoverage(species, site, cond) ?? 1;
      if (rainfedOk || cov >= 1) {
        score += 10;
        reasons.push({ key: "water.supplyOk" });
      } else if (cov >= 0.4) {
        score -= Math.round(15 * (1 - cov));
        reasons.push({ key: "water.supplyLimited" });
      } else {
        score -= 25;
        reasons.push({ key: "water.supplyShort" });
      }
    }
  }

  // Belonging: plants native to this climate zone come first.
  const cultivated = species.status === "cultivated";
  if (species.zones.includes(site.zone)) {
    score += cultivated ? 8 : 15;
    reasons.push({ key: cultivated ? "grown.zone" : "native.zone" });
  } else {
    score -= 10;
    reasons.push({ key: cultivated ? "grown.other" : "native.other" });
  }

  // Design priorities nudge the choice of plants.
  const pr = site.answers.priorities ?? [];
  const weight = (p: (typeof pr)[number]) => (pr.includes(p) ? (pr.indexOf(p) === 0 ? 1.5 : 1) : 0);
  const ph2 = species.phenology;
  if (weight("aesthetics") && (ph2.blossomColor || (ph2.autumnColor && ph2.autumnColor !== "#c9952f"))) {
    score += 6 * weight("aesthetics");
    reasons.push({ key: ph2.blossomColor ? "look.blossom" : "look.autumn" });
  }
  if (weight("shade") && species.form === "tree") score += SHADE_POINTS[species.shadeValue] * 0.4 * weight("shade");
  if (weight("productivity") && species.crop) score += 8 * weight("productivity");
  if (weight("irrigation")) score += WATER_POINTS[species.waterNeed] * 0.3 * weight("irrigation");
  if (weight("biodiversity") && !cultivated) score += 5 * weight("biodiversity");
  if (weight("maintenance") && species.growthRate === "slow" && species.form !== "crop") score += 3 * weight("maintenance");

  // Goals.
  let goalPoints = 0;
  let goalMax = 0;
  if (goals.includes("greenery")) {
    goalMax += 25;
    goalPoints +=
      SHADE_POINTS[species.shadeValue] + (species.growthRate === "fast" ? 5 : species.growthRate === "medium" ? 3 : 0);
    if (species.shadeValue === "high") reasons.push({ key: "shade.high" });
  }
  if (goals.includes("air")) {
    goalMax += 25;
    goalPoints += (species.leafHabit === "evergreen" ? 10 : 0) + SHADE_POINTS[species.shadeValue] * 0.75;
    if (species.leafHabit === "evergreen") reasons.push({ key: "air.evergreen" });
  }
  if (goals.includes("agriculture")) {
    goalMax += 25;
    if (species.crop) {
      goalPoints += 25;
      reasons.push({ key: "crop.yes" });
    }
  }
  score += goalPoints;

  const best = 50 + 5 + 5 + WATER_POINTS.very_low * waterWeight + 15 + goalMax + (cond.supplyM3 ? 10 : 0);
  return { species, score: Math.max(0, Math.min(100, Math.round((score / best) * 100))), reasons, excluded };
}

export function rankSpecies(species: Species[], site: SiteAssessment): SpeciesScore[] {
  const cond = deriveConditions(site);
  return species
    .map((s) => scoreSpecies(s, site, cond))
    .sort((a, b) => Number(a.excluded) - Number(b.excluded) || b.score - a.score);
}

/**
 * Picks a small, diverse palette: the best trees, shrubs and groundcovers that passed every hard constraint.
 * With an agriculture goal, the two best-scoring crop plants are guaranteed a place.
 */
export function choosePalette(
  ranked: SpeciesScore[],
  goals: SiteAssessment["answers"]["goals"] = [],
  max = { tree: 4, shrub: 3, groundcover: 2 },
): SpeciesScore[] {
  const farming = goals.includes("agriculture");
  // Vegetables and field crops only come in with an agriculture goal; cultivated fruit trees only via that goal too.
  const ok = ranked.filter((r) => !r.excluded && (farming || (r.species.status !== "cultivated" && r.species.form !== "crop")));
  const picked: SpeciesScore[] = [];
  if (farming) picked.push(...ok.filter((r) => r.species.crop && r.species.form !== "crop").slice(0, 2));
  for (const form of ["tree", "shrub", "groundcover"] as const) {
    for (const r of ok) {
      if (picked.filter((p) => p.species.form === form).length >= max[form]) break;
      if (r.species.form === form && !picked.includes(r)) picked.push(r);
    }
  }
  if (farming) {
    const bed = ok.find((r) => r.species.form === "crop");
    if (bed) picked.push(bed);
  }
  const order = { tree: 0, shrub: 1, groundcover: 2, crop: 3 };
  return picked.sort((a, b) => order[a.species.form] - order[b.species.form] || b.score - a.score);
}
