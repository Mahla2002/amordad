import { describe, expect, it } from "vitest";
import { crops, irrigationMethods, soils, sources, species, zones } from "../data";

const levels = ["low", "medium", "high"];
const WUCOLS = { very_low: [0, 0.1], low: [0.1, 0.3], medium: [0.4, 0.6], high: [0.7, 0.9] } as const;

describe("species dataset", () => {
  it("has unique ids and valid fields", () => {
    const ids = new Set<string>();
    const zoneIds = new Set(zones.map((z) => z.id));
    for (const s of species) {
      expect(ids.has(s.id), s.id).toBe(false);
      ids.add(s.id);
      expect(["tree", "shrub", "groundcover"]).toContain(s.form);
      for (const t of [s.heatTolerance, s.salinityTolerance, s.windTolerance, s.shadeValue]) expect(levels).toContain(t);
      const [lo, hi] = WUCOLS[s.waterNeed];
      expect(s.cropCoefficient, s.id).toBeGreaterThanOrEqual(lo);
      expect(s.cropCoefficient, s.id).toBeLessThanOrEqual(hi);
      expect(s.zones.length).toBeGreaterThan(0);
      for (const z of s.zones) expect(zoneIds.has(z), `${s.id} ${z}`).toBe(true);
      expect(s.phRange[0]).toBeLessThan(s.phRange[1]);
      for (const m of s.irrigation) expect(irrigationMethods[m], `${s.id} ${m}`).toBeDefined();
      for (const src of s.sources) expect(sources[src], `${s.id} ${src}`).toBeDefined();
      expect(s.names.fa.length && s.names.en.length).toBeGreaterThan(0);
      expect(s.distribution.fa.length && s.notes.fa.length).toBeGreaterThan(0);
    }
  });

  it("covers all seven zones with trees, shrubs and groundcovers", () => {
    expect(zones).toHaveLength(7);
    for (const z of zones) {
      const inZone = species.filter((s) => s.zones.includes(z.id));
      expect(inZone.filter((s) => s.form === "tree").length, z.id).toBeGreaterThanOrEqual(3);
      expect(inZone.filter((s) => s.form === "shrub").length, z.id).toBeGreaterThanOrEqual(2);
      expect(inZone.filter((s) => s.form === "groundcover").length, z.id).toBeGreaterThanOrEqual(1);
    }
  });

  it("links soils and crops to real species and sources", () => {
    const ids = new Set(species.map((s) => s.id));
    for (const s of soils) for (const p of s.plants) expect(ids.has(p), `${s.id} ${p}`).toBe(true);
    for (const c of Object.values(crops)) {
      expect(ids.has(c.species)).toBe(true);
      expect(c.low).toBeLessThan(c.likely);
      expect(c.likely).toBeLessThan(c.high);
      for (const src of c.sources) expect(sources[src]).toBeDefined();
    }
  });
});
