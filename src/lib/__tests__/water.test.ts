import { describe, expect, it } from "vitest";
import { FALLBACK_CLIMATE } from "../assessment";
import { emitterDesign, monthlySupply, waterBalance } from "../water";
import { speciesById } from "../data";
import type { WaterSource } from "../types";

const climate = FALLBACK_CLIMATE.central;
const all = Array.from({ length: 12 }, (_, i) => i + 1);

describe("monthlySupply", () => {
  it("turns well hours per week into monthly volume", () => {
    const well: WaterSource = { id: "a", type: "well", flowLps: 2, hoursPerWeek: 7, months: all };
    // 2 L/s = 7.2 m³/h; 7 h/week; July has 31 days.
    expect(monthlySupply([well], climate)[6]).toBeCloseTo(7.2 * 7 * (31 / 7), 0);
  });

  it("only counts seasonal water in its months and rain by the month's rainfall", () => {
    const seasonal: WaterSource = { id: "b", type: "seasonal", m3PerMonth: 30, months: [3, 4] };
    const roof: WaterSource = { id: "c", type: "rainwater", catchmentM2: 100, tankM3: 5, months: all };
    const s = monthlySupply([seasonal, roof], climate);
    expect(s[2]).toBeCloseTo(30 + (100 * climate[2].precipitationMm * 0.8) / 1000, 1);
    expect(s[6]).toBeCloseTo((100 * climate[6].precipitationMm * 0.8) / 1000, 1);
  });
});

describe("waterBalance", () => {
  it("stores winter rain in a tank for a dry month", () => {
    const roof: WaterSource = { id: "c", type: "rainwater", catchmentM2: 200, tankM3: 10, months: all };
    const demand = Array(12).fill(0);
    demand[5] = 8;
    const b = waterBalance(demand, [roof], climate);
    expect(b[5].fromTankM3).toBeGreaterThan(7);
    expect(b[5].deficitM3).toBeLessThan(1);
  });
});

describe("emitterDesign", () => {
  it("gives big trees more drippers than shrubs", () => {
    const tree = emitterDesign(speciesById.get("celtis-caucasica")!, 3000, 7);
    const shrub = emitterDesign(speciesById.get("berberis-integerrima")!, 300, 7);
    expect(tree.emitters).toBeGreaterThan(shrub.emitters);
    expect(tree.minutesPeak).toBeGreaterThan(0);
  });
});
