import type { Feature, Polygon } from "geojson";

export type Tolerance = "low" | "medium" | "high";
export type WaterNeed = "very_low" | "low" | "medium" | "high";
export type PlantForm = "tree" | "shrub" | "groundcover";

export interface Species {
  id: string;
  scientificName: string;
  names: { fa: string; en: string };
  form: PlantForm;
  matureHeightM: number;
  canopyDiameterM: number;
  waterNeed: WaterNeed;
  /** Plant factor (WUCOLS bands) used to scale reference evapotranspiration. */
  cropCoefficient: number;
  heatTolerance: Tolerance;
  frostTolerance: Tolerance;
  salinityTolerance: Tolerance;
  windTolerance: Tolerance;
  minSoilDepthCm: number;
  shadeValue: Tolerance;
  notes: string;
  verified: boolean;
}

export interface SpeciesDataset {
  region: string;
  label: { en: string; fa: string };
  status: string;
  species: Species[];
}

/** What the person tells us about their site; data sources cannot see these. */
export interface SiteAnswers {
  soilDepth: "shallow" | "medium" | "deep";
  salinity: "no" | "some" | "high";
  windExposure: "sheltered" | "moderate" | "exposed";
  goal: "shade" | "water";
}

export interface MonthlyClimate {
  /** 1 = January */
  month: number;
  meanMaxTempC: number;
  meanMinTempC: number;
  precipitationMm: number;
  et0Mm: number;
}

export interface SoilInfo {
  clayPct: number | null;
  sandPct: number | null;
  ph: number | null;
}

export interface SiteAssessment {
  boundary: Feature<Polygon>;
  centroid: [number, number];
  areaM2: number;
  elevationM: number | null;
  climate: MonthlyClimate[];
  soil: SoilInfo;
  answers: SiteAnswers;
  /** Notes about data that could not be fetched. */
  warnings: string[];
}

export interface SpeciesScore {
  species: Species;
  score: number;
  /** Reasons as translation keys with optional values. */
  reasons: { key: string; value?: string | number }[];
  excluded: boolean;
}

export interface PlantPlacement {
  speciesId: string;
  position: [number, number];
  canopyRadiusM: number;
}

export interface WateringMonth {
  month: number;
  /** Litres per plant per month once established, per species. */
  litresPerPlant: Record<string, number>;
  /** Suggested days between deep watering sessions. */
  intervalDays: number | null;
}

export interface Blueprint {
  placements: PlantPlacement[];
  counts: Record<string, number>;
  canopyCoverPct: number;
  watering: WateringMonth[];
  annualLitres: number;
  lawnAnnualLitres: number;
}
