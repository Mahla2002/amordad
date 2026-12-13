import { describe, expect, it } from "vitest";
import { buildBlueprint, makeProjection, wateringSchedule } from "../blueprint";
import { species, speciesById } from "../data";
import { choosePalette, rankSpecies } from "../recommend";
import { site } from "./fixtures";
import type { Goal } from "../types";

function blueprintFor(goals: Goal[], obstacles = [] as { position: [number, number]; radiusM: number }[]) {
  const s = site({ goals });
  const palette = choosePalette(rankSpecies(species, s), goals).map((r) => r.species);
  return { s, palette, bp: buildBlueprint(s, palette, obstacles) };
}

describe("buildBlueprint", () => {
  it("places trees and shrubs inside the boundary without crowding", () => {
    const { s, bp } = blueprintFor(["greenery"]);
    expect(bp.placements.length).toBeGreaterThan(3);
    const proj = makeProjection(s.centroid);
    const pts = bp.placements.map((p) => ({ xy: proj.toXY(p.position), r: p.canopyRadiusM }));
    for (const p of pts) {
      expect(Math.abs(p.xy[0])).toBeLessThan(21);
      expect(Math.abs(p.xy[1])).toBeLessThan(16);
    }
    for (let i = 0; i < pts.length; i++)
      for (let j = i + 1; j < pts.length; j++) {
        const d = Math.hypot(pts[i].xy[0] - pts[j].xy[0], pts[i].xy[1] - pts[j].xy[1]);
        expect(d).toBeGreaterThanOrEqual((pts[i].r + pts[j].r) * 0.9 - 1e-6);
      }
    expect(new Set(bp.placements.map((p) => p.id)).size).toBe(bp.placements.length);
  });

  it("spreads planting over the whole site instead of one corner", () => {
    const { s, bp } = blueprintFor(["greenery"]);
    const proj = makeProjection(s.centroid);
    const quadrants = new Set(
      bp.placements.map((p) => {
        const [x, y] = proj.toXY(p.position);
        return `${x > 0}${y > 0}`;
      }),
    );
    expect(quadrants.size).toBe(4);
  });

  it("keeps new plants away from existing trees", () => {
    const centre: [number, number] = [51.40022, 35.800135];
    const { s, bp } = blueprintFor(["greenery"], [{ position: centre, radiusM: 6 }]);
    const proj = makeProjection(s.centroid);
    const c = proj.toXY(centre);
    for (const p of bp.placements) {
      const xy = proj.toXY(p.position);
      expect(Math.hypot(xy[0] - c[0], xy[1] - c[1])).toBeGreaterThanOrEqual((6 + p.canopyRadiusM) * 0.9 - 1e-6);
    }
  });

  it("favours the south-west of the site for trees", () => {
    const { s, palette, bp } = blueprintFor(["greenery"]);
    const proj = makeProjection(s.centroid);
    const treeIds = new Set(palette.filter((p) => p.form === "tree").map((p) => p.id));
    const trees = bp.placements.filter((p) => treeIds.has(p.speciesId)).map((p) => proj.toXY(p.position));
    const meanY = trees.reduce((sum, t) => sum + t[1], 0) / trees.length;
    expect(meanY).toBeLessThan(0);
  });

  it("uses far less water than a lawn of the same size", () => {
    const { bp } = blueprintFor(["water"]);
    expect(bp.annualLitres).toBeGreaterThan(0);
    expect(bp.annualLitres / bp.lawnAnnualLitres).toBeLessThan(0.7);
  });
});

describe("wateringSchedule", () => {
  it("needs no watering when rain covers demand and weekly watering in peak summer", () => {
    const sp = speciesById.get("celtis-caucasica")!;
    const schedule = wateringSchedule(
      [
        { month: 1, meanMaxTempC: 8, meanMinTempC: 0, precipitationMm: 50, et0Mm: 30 },
        { month: 7, meanMaxTempC: 37, meanMinTempC: 25, precipitationMm: 0, et0Mm: 230 },
      ],
      [sp],
    );
    expect(schedule[0].litresPerPlant[sp.id]).toBe(0);
    expect(schedule[0].intervalDays).toBeNull();
    expect(schedule[1].intervalDays).toBe(7);
    expect(schedule[1].litresPerPlant[sp.id]).toBe(Math.round(230 * 0.25 * Math.PI * 16));
  });
});
