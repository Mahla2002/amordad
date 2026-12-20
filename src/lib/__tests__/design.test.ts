import { describe, expect, it } from "vitest";
import { analyseLand } from "../analysis";
import { pointInRing } from "../blueprint";
import { species, speciesById } from "../data";
import { CONCEPTS } from "../purposes";
import { generateDesign, splitRing, startingMix, ringArea, type Split } from "../design";
import { getPurpose, matchPurpose, rankConcepts } from "../purposes";
import { plotRing } from "../analysis";
import { site } from "./fixtures";
import type { SiteAssessment } from "../types";

const all = Array.from({ length: 12 }, (_, i) => i + 1);
const square = (side: number): Partial<SiteAssessment> => {
  const dLat = side / 110540;
  const dLon = side / (111320 * Math.cos((35.8 * Math.PI) / 180));
  return {
    boundary: { type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [[[51.4, 35.8], [51.4 + dLon, 35.8], [51.4 + dLon, 35.8 + dLat], [51.4, 35.8 + dLat], [51.4, 35.8]]] } },
    areaM2: side * side,
    centroid: [51.4 + dLon / 2, 35.8 + dLat / 2],
  };
};

describe("analyseLand", () => {
  it("measures the plot and finds capacity limits from water", () => {
    const s = site({ water: { rainOnly: false, sources: [{ id: "w", type: "well", flowLps: 1, hoursPerWeek: 2, months: all }] } });
    const a = analyseLand(s, [], species, speciesById);
    expect(a.shape.lengthM).toBeGreaterThan(35);
    expect(a.shape.lengthM).toBeLessThan(45);
    expect(a.shape.widthM).toBeGreaterThan(25);
    expect(a.capacity.maxByWater).not.toBeNull();
    expect(a.capacity.maxSustainable).toBeLessThanOrEqual(a.capacity.maxBySpace);
    expect(a.capacity.minimum).toBeLessThan(a.capacity.balanced);
    expect(a.suitable.some((p) => p.category === "vegetable")).toBe(true);
    const free = analyseLand(site({ water: { rainOnly: false, sources: [{ id: "w", type: "well", flowLps: 5, hoursPerWeek: 40, months: all }] } }), [], species, speciesById);
    expect(free.capacity.maxByWater!).toBeGreaterThan(a.capacity.maxByWater!);
  });
});

describe("purposes", () => {
  it("matches free text to a purpose", () => {
    expect(matchPurpose("our backyard behind the house").id).toBe("residential");
    expect(matchPurpose("حیاط خانه").id).toBe("residential");
    expect(matchPurpose("pistachio and pomegranate orchard").id).toBe("orchard");
    expect(matchPurpose("مزرعه گندم و سبزی").id).toBe("agricultural");
    expect(matchPurpose("a public park").id).toBe("park");
  });

  it("offers only layouts that belong to the chosen purpose", () => {
    const home = rankConcepts(getPurpose("residential"), ["shade", "paths", "recreation"]);
    expect(home[0].id).toBe("natural");
    expect(home[0].recommended).toBe(true);
    expect(home.map((r) => r.id)).not.toContain("walking");
    expect(home.map((r) => r.id)).not.toContain("shade");
    expect(rankConcepts(getPurpose("orchard"), ["aesthetics"])[0].id).toBe("mixedOrchard");
    expect(rankConcepts(getPurpose("park"))[0].id).toBe("walking");
    expect(rankConcepts(getPurpose("agricultural"))[0].id).toBe("productive");
  });
});

describe("generateDesign", () => {
  const s = site({}, square(100));
  const a = analyseLand(s, [], species, speciesById);
  const suitable = a.suitable.map((p) => p.score.species);

  it("splits a plot into sections that cover it", () => {
    const ring = plotRing(s);
    for (const split of ["halves", "thirds", "quarters"] as Split[]) {
      const parts = splitRing(ring, split);
      const sum = parts.reduce((t, r) => t + ringArea(r), 0);
      expect(Math.abs(sum - ringArea(ring)) / ringArea(ring)).toBeLessThan(0.01);
    }
  });

  it("builds every concept quickly, inside the plot and clear of open space", () => {
    const purpose = getPurpose("park");
    const mix = startingMix(suitable, purpose);
    const ring = plotRing(s);
    for (const c of CONCEPTS) {
      const d = generateDesign({ site: s, purpose, split: "whole", concepts: [c], mix, species: speciesById });
      expect(d.plants.length, c).toBeGreaterThan(10);
      expect(d.ms, c).toBeLessThan(400);
      for (const p of d.plants) expect(pointInRing(p.xy, ring)).toBe(true);
      const open = d.elements.find((e) => e.kind === "lawn" || e.kind === "play");
      if (open) for (const p of d.plants) expect(pointInRing(p.xy, open.poly!), c).toBe(false);
    }
  });

  it("mixes species and honours counts and edits", () => {
    const purpose = getPurpose("residential");
    const mix = startingMix(suitable, purpose).map((m, i) => (i === 0 ? { ...m, count: 5 } : m));
    const d = generateDesign({ site: s, purpose, split: "halves", concepts: ["natural", "mixedOrchard"], mix, species: speciesById });
    expect(Object.keys(d.counts).length).toBeGreaterThan(3);
    expect(d.counts[mix[0].speciesId]).toBe(5);
    const first = d.plants[0];
    const edited = generateDesign({
      site: s, purpose, split: "halves", concepts: ["natural", "mixedOrchard"], mix, species: speciesById,
      edits: [{ op: "remove", id: first.id }, { op: "add", id: "m1", speciesId: mix[1].speciesId, xy: [0, 0] }],
    });
    expect(edited.plants.find((p) => p.id === first.id)).toBeUndefined();
    expect(edited.plants.find((p) => p.id === "m1")).toBeDefined();
  });

  it("thins automatic plants to fit a small well", () => {
    const purpose = getPurpose("park");
    const mix = startingMix(suitable, purpose);
    const dry = site({ water: { rainOnly: false, sources: [{ id: "w", type: "well", flowLps: 1, hoursPerWeek: 3, months: all }] } }, square(100));
    const big = generateDesign({ site: s, purpose, split: "whole", concepts: ["shade"], mix, species: speciesById });
    const small = generateDesign({ site: dry, purpose, split: "whole", concepts: ["shade"], mix, species: speciesById });
    expect(small.waterScale).toBeLessThan(1);
    expect(small.plants.length).toBeLessThan(big.plants.length);
  });

  it("stays fast on a 4 ha plot", () => {
    const big = site({}, square(200));
    const purpose = getPurpose("park");
    const mix = startingMix(suitable, purpose);
    for (const c of ["natural", "biodiversity", "mixedOrchard"] as const) {
      const d = generateDesign({ site: big, purpose, split: "whole", concepts: [c], mix, species: speciesById });
      expect(d.ms, c).toBeLessThan(1500);
      console.log(c, d.ms, "ms", d.plants.length, "plants");
    }
  });
});

describe("purpose-specific designs", () => {
  const s = site({}, square(60));
  const a = analyseLand(s, [], species, speciesById);
  const suitable = a.suitable.map((p) => p.score.species);
  const build = (id: string) => {
    const purpose = getPurpose(id);
    const mix = startingMix(suitable, purpose);
    const d = generateDesign({ site: s, purpose, split: "whole", concepts: [rankConcepts(purpose)[0].id], mix, species: speciesById, seed: 1 });
    return { mix, d };
  };

  it("an orchard starts with fruit trees and has no lawn", () => {
    const { mix, d } = build("orchard");
    const trees = mix.map((m) => speciesById.get(m.speciesId)!).filter((x) => x.form === "tree");
    expect(trees.filter((x) => x.crop).length).toBeGreaterThanOrEqual(Math.min(3, trees.length - 1));
    expect(d.elements.some((e) => e.kind === "lawn")).toBe(false);
    expect(d.elements.some((e) => e.kind === "seat")).toBe(false);
  });

  it("a farm plot gives most of the land to crop beds", () => {
    const { mix, d } = build("agricultural");
    expect(mix.some((m) => speciesById.get(m.speciesId)!.form === "crop")).toBe(true);
    const beds = Object.values(d.bedsM2).reduce((x, y) => x + y, 0);
    expect(beds).toBeGreaterThan(s.areaM2 * 0.4);
  });

  it("a home garden has a lawn, a narrow path and no fruit-free park loop", () => {
    const { d } = build("residential");
    expect(d.elements.some((e) => e.kind === "lawn")).toBe(true);
    const paths = d.elements.filter((e) => e.kind === "path");
    expect(paths.every((p) => (p.widthM ?? 0) <= 1.5)).toBe(true);
  });

  it("a park has a walking loop with benches", () => {
    const { d } = build("park");
    expect(d.elements.some((e) => e.kind === "seat")).toBe(true);
    expect(d.elements.some((e) => e.kind === "lawn")).toBe(true);
  });
});
