import cropsJson from "@/data/crops.json";
import irrigationJson from "@/data/irrigation.json";
import soilsJson from "@/data/soils.json";
import sourcesJson from "@/data/sources.json";
import speciesJson from "@/data/species.json";
import zonesJson from "@/data/zones.json";
import type { Bi, Crop, CropId, IrrigationMethod, Soil, Species, Zone, ZoneId } from "./types";

export const species = speciesJson.species as Species[];
export const zones = zonesJson as Zone[];
export const soils = soilsJson as Soil[];
export const crops = cropsJson as Record<CropId, Crop>;
export const irrigationMethods = irrigationJson as Record<IrrigationMethod, { name: Bi; text: Bi }>;
export const sources = sourcesJson as Record<string, string>;

export const speciesById = new Map(species.map((s) => [s.id, s]));
export const zoneById = new Map(zones.map((z) => [z.id, z]));
export const soilById = new Map(soils.map((s) => [s.id, s]));

export const speciesInZone = (zone: ZoneId) => species.filter((s) => s.zones.includes(zone));
