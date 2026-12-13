import data from "@/data/species-iran-central.json";
import type { Species, SpeciesDataset } from "./types";

export const dataset = data as SpeciesDataset;
export const speciesById = new Map<string, Species>(dataset.species.map((s) => [s.id, s]));
