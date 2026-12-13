import { describe, expect, it, vi } from "vitest";
import { assessSite, parseSoilGrids, summariseDailyClimate } from "../assessment";
import { garden } from "./fixtures";

const answers = { soilDepth: "deep", salinity: "no", windExposure: "moderate", goal: "shade" } as const;

describe("summariseDailyClimate", () => {
  it("averages temperatures and averages monthly totals across years", () => {
    const daily = {
      time: ["2023-07-01", "2023-07-02", "2024-07-01"],
      temperature_2m_max: [36, 38, 40],
      temperature_2m_min: [24, 26, null],
      precipitation_sum: [0, 2, 4],
      et0_fao_evapotranspiration: [8, 8, 7],
    };
    const july = summariseDailyClimate(daily)[6];
    expect(july.meanMaxTempC).toBe(38);
    expect(july.meanMinTempC).toBe(25);
    expect(july.precipitationMm).toBe(3); // 2023: 2, 2024: 4
    expect(july.et0Mm).toBe(11.5); // 2023: 16, 2024: 7
  });
});

describe("parseSoilGrids", () => {
  it("applies the d_factor of each layer", () => {
    const soil = parseSoilGrids({
      properties: {
        layers: [
          { name: "clay", unit_measure: { d_factor: 10 }, depths: [{ label: "5-15cm", values: { mean: 254 } }] },
          { name: "sand", unit_measure: { d_factor: 10 }, depths: [{ label: "5-15cm", values: { mean: 381 } }] },
          { name: "phh2o", unit_measure: { d_factor: 10 }, depths: [{ label: "5-15cm", values: { mean: null } }] },
        ],
      },
    });
    expect(soil).toEqual({ clayPct: 25.4, sandPct: 38.1, ph: null });
  });
});

describe("assessSite", () => {
  it("falls back to Tehran normals and warns when services fail", async () => {
    const failing = vi.fn(async () => new Response("down", { status: 503 }));
    const site = await assessSite(garden, answers, failing as unknown as typeof fetch);
    expect(site.warnings).toEqual(["climateUnavailable", "soilUnavailable"]);
    expect(site.climate).toHaveLength(12);
    expect(site.areaM2).toBeGreaterThan(1100);
    expect(site.areaM2).toBeLessThan(1300);
  });
});
