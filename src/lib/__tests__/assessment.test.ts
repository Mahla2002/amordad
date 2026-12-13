import type { SiteAnswers } from "../types";
import { describe, expect, it, vi } from "vitest";
import { assessSite, parseSoilGrids, summariseDailyClimate } from "../assessment";
import { garden } from "./fixtures";

const answers = { soilDepth: "deep", salinity: "no", windExposure: "moderate", goals: ["greenery"] } satisfies SiteAnswers;

describe("summariseDailyClimate", () => {
  it("averages temperatures, averages monthly totals across years and keeps extremes", () => {
    const daily = {
      time: ["2023-07-01", "2023-07-02", "2024-07-01", "2024-01-10"],
      temperature_2m_max: [36, 38, 40, 5],
      temperature_2m_min: [24, 26, null, -12],
      precipitation_sum: [0, 2, 4, 10],
      et0_fao_evapotranspiration: [8, 8, 7, 1],
    };
    const s = summariseDailyClimate(daily);
    const july = s.monthly[6];
    expect(july.meanMaxTempC).toBe(38);
    expect(july.meanMinTempC).toBe(25);
    expect(july.precipitationMm).toBe(3);
    expect(july.et0Mm).toBe(11.5);
    expect(s.absoluteMinC).toBe(-12);
    expect(s.absoluteMaxC).toBe(40);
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
  it("falls back to zone normals and warns when services fail", async () => {
    const failing = vi.fn(async () => new Response("down", { status: 503 }));
    const site = await assessSite(garden, answers, failing as unknown as typeof fetch);
    expect(site.warnings).toEqual(["climateUnavailable", "soilUnavailable"]);
    expect(site.zone).toBe("central");
    expect(site.koppen).toBe("BSk");
    expect(site.areaM2).toBeGreaterThan(1100);
    expect(site.areaM2).toBeLessThan(1300);
  });
});
