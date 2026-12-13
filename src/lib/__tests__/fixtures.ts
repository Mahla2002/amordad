import type { Feature, Polygon } from "geojson";
import { FALLBACK_CLIMATE } from "../assessment";
import type { SiteAnswers, SiteAssessment } from "../types";

/** Roughly a 40 m x 30 m garden in northern Tehran. */
export const garden: Feature<Polygon> = {
  type: "Feature",
  properties: {},
  geometry: {
    type: "Polygon",
    coordinates: [[
      [51.4, 35.8],
      [51.40044, 35.8],
      [51.40044, 35.80027],
      [51.4, 35.80027],
      [51.4, 35.8],
    ]],
  },
};

export function site(answers: Partial<SiteAnswers> = {}, extra: Partial<SiteAssessment> = {}): SiteAssessment {
  return {
    boundary: garden,
    centroid: [51.40022, 35.800135],
    areaM2: 1200,
    elevationM: 1300,
    climate: FALLBACK_CLIMATE.central,
    absoluteMinC: -9,
    absoluteMaxC: 42,
    koppen: "BSk",
    zone: "central",
    soil: { clayPct: 25, sandPct: 40, ph: 7.9, wrbClass: "Calcisols", wrbProbability: 40 },
    answers: { soilDepth: "deep", salinity: "no", windExposure: "moderate", goals: ["greenery"], ...answers },
    warnings: [],
    ...extra,
  };
}
