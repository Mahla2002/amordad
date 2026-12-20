import type { Feature, Polygon } from "geojson";

export type Bi = { fa: string; en: string };
export type Tolerance = "low" | "medium" | "high";
export type WaterNeed = "very_low" | "low" | "medium" | "high";
export type PlantForm = "tree" | "shrub" | "groundcover" | "crop";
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
export type CropId = string;
export type CrownShape =
  | "round"
  | "oval"
  | "columnar"
  | "conical"
  | "umbrella"
  | "spreading"
  | "weeping"
  | "palm"
  | "vase"
  | "vine"
  | "shrub"
  | "crop";
export type PlantingType =
  | "dormant"
  | "spring_autumn"
  | "tender"
  | "warm_annual"
  | "cool_annual"
  | "autumn_sown"
  | "corm"
  | "desert";
export type YieldFactor =
  | "age"
  | "water"
  | "soil"
  | "pruning"
  | "pests"
  | "alternate"
  | "salinity"
  | "variety"
  | "heat"
  | "frost"
  | "pollination"
  | "chill";

export interface Phenology {
  shape: CrownShape;
  /** Months (1 = January) with visible flowers. */
  blossom: number[];
  blossomColor: string | null;
  /** Months with ripe fruit on the plant. */
  fruit: number[];
  fruitColor: string | null;
  /** Autumn leaf colour of deciduous plants; null for evergreens and annuals. */
  autumnColor: string | null;
}

export interface Species {
  id: string;
  scientificName: string;
  family: string;
  names: Bi;
  form: PlantForm;
  leafHabit: "deciduous" | "evergreen" | "annual";
  zones: ZoneId[];
  status: "native" | "heritage" | "naturalized" | "cultivated";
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
  phenology: Phenology;
  planting: { type: PlantingType; seasonMonths: number | null };
  /** Annual crops live for one season and are planted in beds. */
  annual: boolean;
  grafted: boolean;
  varieties: Bi[];
  /** Planting distance between plants in metres. */
  spacingM: number;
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
  /** "plant": kg per plant per year at full bearing. "m2": kg per m² of bed per season. */
  unit: "plant" | "m2";
  min: number;
  likely: number;
  max: number;
  /** Age in years at first harvest and at full production (0 for annual crops). */
  firstBearing: number;
  fullBearing: number;
  factors: YieldFactor[];
  sources: string[];
  note: Bi;
}

export type Goal = "agriculture" | "greenery" | "air" | "water";

/** What the person tells us about their site; data sources cannot see these. */
export type WaterSourceType = "well" | "municipal" | "network" | "seasonal" | "rainwater" | "other";

export interface WaterSource {
  id: string;
  type: WaterSourceType;
  /** Pump or canal flow in litres per second (well, network). */
  flowLps?: number;
  /** Hours of access per week (well). */
  hoursPerWeek?: number;
  /** Hours per irrigation turn and days between turns (network share, haqabeh). */
  hoursPerTurn?: number;
  daysBetweenTurns?: number;
  /** Fixed volume per month in m³ (municipal, seasonal, other). */
  m3PerMonth?: number;
  /** Roof or paved catchment area in m² and storage tank in m³ (rainwater). */
  catchmentM2?: number;
  tankM3?: number;
  /** Months (1–12) in which the source is available. */
  months: number[];
}

/** A purpose id from `purposes.ts` (older plans used six of them: residential, playground, hospital, commercial, agricultural, park). */
export type LandUse = string;
export type Priority =
  | "aesthetics"
  | "shade"
  | "paths"
  | "productivity"
  | "irrigation"
  | "maintenance"
  | "recreation"
  | "biodiversity";

export interface SiteAnswers {
  soilDepth: "shallow" | "medium" | "deep";
  salinity: "no" | "some" | "high";
  windExposure: "sheltered" | "moderate" | "exposed";
  goals: Goal[];
  /** Water the person can use for irrigation. Missing or empty means unknown. */
  water?: { sources: WaterSource[]; rainOnly: boolean };
  landUse?: LandUse;
  /** Design priorities, most important first. */
  priorities?: Priority[];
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
  /** Planting pattern used; plans saved before v3 have none. */
  layout?: "natural" | "grid" | "triangular" | "perimeter" | "clusters" | "avenue";
  /** Bed area in m² for groundcovers and crops. */
  bedsM2?: Record<string, number>;
  /** Paths and open areas kept clear of planting, in longitude/latitude. */
  features?: { paths: { line: [number, number][]; widthM: number }[]; open: [number, number][][] };
}
