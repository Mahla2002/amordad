import type { Feature, Polygon } from "geojson";

export type Bi = { fa: string; en: string };
export type Tolerance = "low" | "medium" | "high";
export type WaterNeed = "very_low" | "low" | "medium" | "high";
export type PlantForm = "tree" | "shrub" | "groundcover";
export type ZoneId = "hyrcanian" | "zagros" | "highlands" | "central" | "deserts" | "khuzestan" | "gulf";
export type SoilTexture = "sandy" | "loamy" | "clayey" | "rocky";
export type IrrigationMethod =
  | "drip"
  | "subsurface_drip"
  | "deep_pipe"
  | "micro_catchment"
  | "basin"
  | "furrow"
  | "rainfed"
  | "tidal";
export type CropId = "pistachio" | "pomegranate" | "almond" | "fig" | "barberry";

export interface Species {
  id: string;
  scientificName: string;
  family: string;
  names: Bi;
  form: PlantForm;
  leafHabit: "deciduous" | "evergreen";
  zones: ZoneId[];
  status: "native" | "heritage" | "naturalized";
  matureHeightM: number;
  canopyDiameterM: number;
  growthRate: "slow" | "medium" | "fast";
  waterNeed: WaterNeed;
  /** Plant factor (WUCOLS bands) used to scale reference evapotranspiration. */
  cropCoefficient: number;
  /** Approximate lowest temperature the established plant survives. */
  minTempC: number;
  heatTolerance: Tolerance;
  salinityTolerance: Tolerance;
  windTolerance: Tolerance;
  soilTextures: SoilTexture[];
  phRange: [number, number];
  minSoilDepthCm: number;
  shadeValue: Tolerance;
  irrigation: IrrigationMethod[];
  crop: CropId | null;
  /** False for plants that only grow in special habitats such as tidal mangroves. */
  plannerEligible: boolean;
  distribution: Bi;
  notes: Bi;
  sources: string[];
  confidence: "high" | "medium" | "low";
  verified: boolean;
}

export interface Zone {
  id: ZoneId;
  color: string;
  name: Bi;
  short: Bi;
  phyto: Bi;
  koppen: string[];
  rainfall: [number, number];
  summerHigh: [number, number];
  winterLow: [number, number];
  desc: Bi;
  caution: Bi;
  soils: string[];
  cities: { name: Bi; lat: number; lon: number }[];
}

export interface Soil {
  id: string;
  wrb: string;
  usda: string;
  color: string;
  name: Bi;
  where: Bi;
  traits: Bi;
  caution: Bi;
  vegetation: Bi;
  plants: string[];
  irrigation: IrrigationMethod[];
}

export interface Crop {
  species: string;
  product: Bi;
  /** Tonnes per hectare of orchard at full bearing. */
  likely: number;
  low: number;
  high: number;
  firstBearing: number;
  fullBearing: number;
  sources: string[];
  note: Bi;
}

export type Goal = "agriculture" | "greenery" | "air" | "water";

/** What the person tells us about their site; data sources cannot see these. */
export interface SiteAnswers {
  soilDepth: "shallow" | "medium" | "deep";
  salinity: "no" | "some" | "high";
  windExposure: "sheltered" | "moderate" | "exposed";
  goals: Goal[];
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
  /** Most probable WRB reference soil group from SoilGrids, if available. */
  wrbClass: string | null;
  wrbProbability: number | null;
}

export interface SiteAssessment {
  boundary: Feature<Polygon>;
  centroid: [number, number];
  areaM2: number;
  elevationM: number | null;
  climate: MonthlyClimate[];
  /** Lowest daily minimum temperature over the climate record. */
  absoluteMinC: number | null;
  /** Highest daily maximum temperature over the climate record. */
  absoluteMaxC: number | null;
  koppen: string | null;
  zone: ZoneId;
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
  id: string;
  speciesId: string;
  position: [number, number];
  canopyRadiusM: number;
}

export interface ExistingPlant {
  id: string;
  speciesId: string;
  position: [number, number];
  ageYears: number;
  heightM: number;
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
