import { describe, expect, it } from "vitest";
import { speciesById } from "../data";
import { ageForHeight, forecastYear, instancesFrom, sizeAt, yieldsAt } from "../forecast";

const oak = speciesById.get("quercus-brantii")!;
const pistachio = speciesById.get("pistacia-vera")!;

describe("growth", () => {
  it("grows monotonically towards, but never past, mature size", () => {
    let last = 0;
    for (const age of [1, 5, 10, 20, 40, 80]) {
      const h = sizeAt(oak, age).heightM;
      expect(h).toBeGreaterThanOrEqual(last);
      expect(h).toBeLessThanOrEqual(oak.matureHeightM);
      last = h;
    }
  });

  it("keeps low ≤ likely ≤ high", () => {
    for (const age of [3, 10, 30]) {
      expect(sizeAt(oak, age, "low").heightM).toBeLessThanOrEqual(sizeAt(oak, age, "likely").heightM);
      expect(sizeAt(oak, age, "likely").heightM).toBeLessThanOrEqual(sizeAt(oak, age, "high").heightM);
    }
  });

  it("inverts height back to age", () => {
    const h = sizeAt(oak, 25).heightM;
    expect(ageForHeight(oak, h)).toBeCloseTo(25, 0);
  });
});

describe("forecastYear", () => {
  const plants = instancesFrom(
    [
      { id: "p1", speciesId: "quercus-brantii", position: [51.4, 35.8], canopyRadiusM: 6 },
      { id: "p2", speciesId: "pistacia-vera", position: [51.4001, 35.8], canopyRadiusM: 2.5 },
    ],
    [{ id: "e1", speciesId: "celtis-caucasica", position: [51.4002, 35.8], ageYears: 15, heightM: 6 }],
    speciesById,
  );

  it("increases cover, pollution capture and carbon over time", () => {
    const y0 = forecastYear(plants, [], 500, 0);
    const y30 = forecastYear(plants, [], 500, 30);
    expect(y30.canopyCoverPct.likely).toBeGreaterThan(y0.canopyCoverPct.likely);
    expect(y30.pollutionKgPerYear.likely).toBeGreaterThan(y0.pollutionKgPerYear.likely);
    expect(y30.carbonKgCO2PerYear.likely).toBeGreaterThan(y0.carbonKgCO2PerYear.likely);
    expect(y30.canopyCoverPct.low).toBeLessThanOrEqual(y30.canopyCoverPct.high);
  });

  it("gives no pistachio crop before first bearing and a min–max range afterwards", () => {
    expect(yieldsAt(plants, 0)[0].kg.likely).toBe(0);
    const later = yieldsAt(plants, 20)[0];
    expect(later.crop).toBe("pistachio");
    expect(later.kg.low).toBeLessThan(later.kg.likely);
    expect(later.kg.likely).toBeLessThan(later.kg.high);
    // One mature tree on 25 m² at 1.76 t/ha is about 4.4 kg.
    expect(later.kg.likely).toBeCloseTo((pistachio.canopyDiameterM ** 2 / 10000) * 1.76 * 1000, 0);
  });

  it("scales annual crop beds by area and by the share of water available", () => {
    const tomato = speciesById.get("solanum-lycopersicum")!;
    const count = Math.round(10 / tomato.spacingM ** 2);
    const full = yieldsAt([], 0, [{ species: tomato, count }])[0];
    expect(full.kg.likely).toBeCloseTo(count * tomato.spacingM ** 2 * 5, -1);
    const half = yieldsAt([], 0, [{ species: tomato, count }], 0.5)[0];
    expect(half.kg.high).toBeCloseTo(full.kg.high / 2, -1);
  });
});
