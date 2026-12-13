import { describe, expect, it } from "vitest";
import { dataset } from "../species";

const levels = ["low", "medium", "high"];
const WUCOLS = { very_low: [0, 0.1], low: [0.1, 0.3], medium: [0.4, 0.6], high: [0.7, 0.9] } as const;

describe("species dataset", () => {
  it("has unique ids and valid fields", () => {
    const ids = new Set<string>();
    for (const s of dataset.species) {
      expect(ids.has(s.id), s.id).toBe(false);
      ids.add(s.id);
      expect(["tree", "shrub", "groundcover"]).toContain(s.form);
      expect(["very_low", "low", "medium", "high"]).toContain(s.waterNeed);
      for (const t of [s.heatTolerance, s.frostTolerance, s.salinityTolerance, s.windTolerance, s.shadeValue]) {
        expect(levels).toContain(t);
      }
      // Plant factors follow the WUCOLS water-use bands.
      const [lo, hi] = WUCOLS[s.waterNeed];
      expect(s.cropCoefficient, s.id).toBeGreaterThanOrEqual(lo);
      expect(s.cropCoefficient, s.id).toBeLessThanOrEqual(hi);
      expect(s.canopyDiameterM).toBeGreaterThan(0);
      expect(s.names.fa.length).toBeGreaterThan(0);
      expect(s.names.en.length).toBeGreaterThan(0);
    }
  });
});
