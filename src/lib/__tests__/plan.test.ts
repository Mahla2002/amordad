import { describe, expect, it } from "vitest";
import { buildBlueprint, makeProjection } from "../blueprint";
import { species, speciesById } from "../data";
import { buildPlan, rankLayouts, suggestCounts } from "../plan";
import { choosePalette, rankSpecies } from "../recommend";
import { site } from "./fixtures";
import type { SiteAnswers } from "../types";

const all = Array.from({ length: 12 }, (_, i) => i + 1);

describe("rankLayouts", () => {
  it("recommends rows for farms and an open centre for playgrounds", () => {
    expect(["grid", "triangular"]).toContain(rankLayouts("agricultural", ["productivity", "irrigation"])[0].id);
    expect(rankLayouts("playground", ["recreation", "shade"])[0].id).toBe("perimeter");
    expect(rankLayouts("hospital", ["paths", "maintenance"])[0].id).toBe("avenue");
  });
});

describe("layouts", () => {
  const palette = (a: Partial<SiteAnswers>) => {
    const s = site(a);
    return { s, list: choosePalette(rankSpecies(species, s), s.answers.goals).map((r) => r.species) };
  };

  it("keeps the playground centre open", () => {
    const { s, list } = palette({ landUse: "playground" });
    const bp = buildBlueprint(s, list, { layout: "perimeter" });
    const proj = makeProjection(s.centroid);
    expect(bp.placements.length).toBeGreaterThan(3);
    for (const p of bp.placements) {
      const [x, y] = proj.toXY(p.position);
      // The open centre is the plot scaled to 60% around its middle: |x| < 12 and |y| < 9 for a 40 × 30 m plot.
      expect(Math.abs(x) < 11.5 && Math.abs(y) < 8.5).toBe(false);
    }
  });

  it("plants orchards in rows at each species' spacing", () => {
    const s = site({ goals: ["agriculture"], landUse: "agricultural" });
    const pist = speciesById.get("pistacia-vera")!;
    const bp = buildBlueprint(s, [pist], { layout: "grid" });
    const proj = makeProjection(s.centroid);
    const ys = new Set(bp.placements.map((p) => Math.round(proj.toXY(p.position)[1] * 10)));
    expect(bp.placements.length).toBeGreaterThan(10);
    expect(ys.size).toBeLessThan(bp.placements.length / 2);
  });

  it("gives every species its rows in an orchard", () => {
    const s = site({ goals: ["agriculture"], landUse: "agricultural" });
    const list = ["pistacia-vera", "ficus-carica", "ziziphus-jujuba", "punica-granatum"].map((id) => speciesById.get(id)!);
    const bp = buildBlueprint(s, list, { layout: "triangular", counts: Object.fromEntries(list.map((x) => [x.id, 5])) });
    for (const x of list) expect(bp.counts[x.id], x.id).toBe(5);
    const auto = buildBlueprint(s, list, { layout: "grid" });
    for (const x of list) expect(auto.counts[x.id] ?? 0, x.id).toBeGreaterThan(2);
  });

  it("honours requested counts", () => {
    const { s, list } = palette({});
    const trees = list.filter((x) => x.form === "tree");
    const { blueprint } = buildPlan(s, trees, trees.map((t, i) => ({ speciesId: t.id, count: i === 0 ? 3 : 1 })), "natural");
    expect(blueprint.counts[trees[0].id]).toBe(3);
    expect(blueprint.counts[trees[1].id]).toBe(1);
  });
});

describe("suggestCounts", () => {
  it("cuts counts to fit a small well and explains it", () => {
    const pist = speciesById.get("pistacia-vera")!;
    const fig = speciesById.get("ficus-carica")!;
    const free = suggestCounts(site({ goals: ["agriculture"] }), [pist, fig], "grid");
    const tiny = suggestCounts(
      site({
        goals: ["agriculture"],
        water: { rainOnly: false, sources: [{ id: "w", type: "well", flowLps: 1, hoursPerWeek: 1, months: all }] },
      }),
      [pist, fig],
      "grid",
    );
    expect(free.waterScale).toBe(1);
    expect(tiny.waterScale).toBeLessThan(1);
    expect(tiny.suggestions[0].limit).toBe("water");
    expect(tiny.suggestions[0].count).toBeLessThan(free.suggestions[0].count);
    expect(tiny.tightMonth).not.toBeNull();
  });
});
