import { describe, expect, it } from "vitest";
import citiesJson from "@/data/cities.json";
import { cityGrid, hotspots, inPolygon, type City } from "../city";

const cities = citiesJson as City[];
const tehran = cities.find((c) => c.id === "tehran")!;

describe("cityGrid", () => {
  const cells = cityGrid(tehran);

  it("covers the city with cells inside its outline and centres the heat anomaly on zero", () => {
    expect(cells.length).toBeGreaterThan(300);
    for (const c of cells) expect(inPolygon(c.center, tehran.outline)).toBe(true);
    const mean = cells.reduce((s, c) => s + c.heat, 0) / cells.length;
    expect(Math.abs(mean)).toBeLessThan(0.1);
  });

  it("makes parks cooler and greener than the airport", () => {
    const near = (lon: number, lat: number) =>
      cells.reduce((b, c) => (Math.hypot(c.center[0] - lon, c.center[1] - lat) < Math.hypot(b.center[0] - lon, b.center[1] - lat) ? c : b));
    const park = near(51.205, 35.742);
    const airport = near(51.313, 35.689);
    expect(park.heat).toBeLessThan(airport.heat);
    expect(park.cover).toBeGreaterThan(airport.cover);
    expect(airport.priority).toBeGreaterThan(park.priority);
  });

  it("names separate hotspots", () => {
    const hs = hotspots(tehran, cells, 5);
    expect(hs).toHaveLength(5);
    expect(new Set(hs.map((h) => h.cell.id)).size).toBe(5);
  });

  it("builds a grid for every city", () => {
    for (const c of cities) expect(cityGrid(c).length, c.id).toBeGreaterThan(50);
  });
});
