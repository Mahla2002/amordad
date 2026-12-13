import { describe, expect, it } from "vitest";
import { choosePalette, rankSpecies } from "../recommend";
import { dataset } from "../species";
import { site } from "./fixtures";

const byId = (ranked: ReturnType<typeof rankSpecies>, id: string) => ranked.find((r) => r.species.id === id)!;

describe("rankSpecies", () => {
  it("excludes species whose roots need deeper soil than the site has", () => {
    const ranked = rankSpecies(dataset.species, site({ soilDepth: "shallow" }));
    expect(byId(ranked, "platanus-orientalis").excluded).toBe(true);
    expect(byId(ranked, "thymus-kotschyanus").excluded).toBe(false);
  });

  it("excludes salt-sensitive species on very saline soil", () => {
    const ranked = rankSpecies(dataset.species, site({ salinity: "high" }));
    expect(byId(ranked, "cercis-griffithii").excluded).toBe(true);
    expect(byId(ranked, "elaeagnus-angustifolia").excluded).toBe(false);
  });

  it("ranks drought-hardy species above thirsty ones when saving water", () => {
    const ranked = rankSpecies(dataset.species, site({ goal: "water" }));
    expect(byId(ranked, "pistacia-atlantica").score).toBeGreaterThan(byId(ranked, "platanus-orientalis").score);
  });

  it("puts excluded species last", () => {
    const ranked = rankSpecies(dataset.species, site({ soilDepth: "shallow" }));
    const firstExcluded = ranked.findIndex((r) => r.excluded);
    expect(ranked.slice(firstExcluded).every((r) => r.excluded)).toBe(true);
  });
});

describe("choosePalette", () => {
  it("returns at most 3 trees, 3 shrubs and 2 groundcovers, none excluded", () => {
    const palette = choosePalette(rankSpecies(dataset.species, site()));
    const forms = palette.map((p) => p.species.form);
    expect(forms.filter((f) => f === "tree")).toHaveLength(3);
    expect(forms.filter((f) => f === "shrub")).toHaveLength(3);
    expect(forms.filter((f) => f === "groundcover")).toHaveLength(2);
    expect(palette.every((p) => !p.excluded)).toBe(true);
  });
});
