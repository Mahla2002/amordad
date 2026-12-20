import { describe, expect, it } from "vitest";
import { FALLBACK_CLIMATE } from "../assessment";
import { growingMonths, leafState, monthRuns, plantingMonths } from "../calendar";
import { speciesById } from "../data";

const sp = (id: string) => speciesById.get(id)!;

describe("plantingMonths", () => {
  it("plants deciduous trees while dormant, later in cold Tabriz than in Tehran", () => {
    const tehran = plantingMonths(sp("prunus-armeniaca"), FALLBACK_CLIMATE.central);
    expect(tehran).toEqual(expect.arrayContaining([12, 1, 2]));
    expect(tehran).not.toContain(7);
    const tabriz = plantingMonths(sp("prunus-armeniaca"), FALLBACK_CLIMATE.highlands);
    expect(tabriz).not.toContain(1);
    expect(tabriz).toContain(3);
  });

  it("grows tomatoes in spring on the plateau and in winter in Ahvaz", () => {
    const tehran = plantingMonths(sp("solanum-lycopersicum"), FALLBACK_CLIMATE.central);
    expect(tehran).toContain(4);
    expect(tehran).not.toContain(11);
    const ahvaz = plantingMonths(sp("solanum-lycopersicum"), FALLBACK_CLIMATE.khuzestan);
    expect(ahvaz).toContain(11);
    expect(ahvaz).not.toContain(6);
  });

  it("sows wheat in autumn", () => {
    expect(plantingMonths(sp("triticum-aestivum"), FALLBACK_CLIMATE.central)).toEqual([10, 11]);
  });

  it("gives annual crops a growing season and perennials the whole year", () => {
    expect(growingMonths(sp("solanum-lycopersicum"), FALLBACK_CLIMATE.central)).toEqual([4, 5, 6, 7]);
    expect(growingMonths(sp("quercus-brantii"), FALLBACK_CLIMATE.central)).toHaveLength(12);
  });
});

describe("leafState and monthRuns", () => {
  it("turns deciduous trees bare in winter and keeps evergreens in leaf", () => {
    const c = FALLBACK_CLIMATE.central;
    expect(leafState(sp("prunus-armeniaca"), 1, c)).toBe("bare");
    expect(leafState(sp("prunus-armeniaca"), 7, c)).toBe("leaf");
    expect(leafState(sp("prunus-armeniaca"), 11, c)).toBe("autumn");
    expect(leafState(sp("cupressus-sempervirens"), 1, c)).toBe("leaf");
  });

  it("joins months across the new year", () => {
    expect(monthRuns([11, 12, 1, 2])).toEqual([[11, 2]]);
    expect(monthRuns([3, 4, 10, 11])).toEqual([
      [3, 4],
      [10, 11],
    ]);
  });
});
