import { describe, expect, it } from "vitest";
import { species } from "../data";
import { choosePalette, rankSpecies } from "../recommend";
import { site } from "./fixtures";

const byId = (ranked: ReturnType<typeof rankSpecies>, id: string) => ranked.find((r) => r.species.id === id)!;

describe("rankSpecies", () => {
  it("excludes species whose roots need deeper soil than the site has", () => {
    const ranked = rankSpecies(species, site({ soilDepth: "shallow" }));
    expect(byId(ranked, "platanus-orientalis").excluded).toBe(true);
    expect(byId(ranked, "thymus-kotschyanus").excluded).toBe(false);
  });

  it("excludes salt-sensitive species on very saline soil", () => {
    const ranked = rankSpecies(species, site({ salinity: "high" }));
    expect(byId(ranked, "cercis-griffithii").excluded).toBe(true);
    expect(byId(ranked, "elaeagnus-angustifolia").excluded).toBe(false);
  });

  it("excludes frost-tender species where winters get too cold", () => {
    const ranked = rankSpecies(species, site());
    expect(byId(ranked, "prosopis-cineraria").excluded).toBe(true);
    expect(byId(ranked, "ziziphus-spina-christi").excluded).toBe(true);
  });

  it("never recommends mangroves for a garden", () => {
    const gulf = site({}, { zone: "gulf", absoluteMinC: 8, absoluteMaxC: 46 });
    expect(byId(rankSpecies(species, gulf), "avicennia-marina").excluded).toBe(true);
  });

  it("ranks drought-hardy species above thirsty ones when saving water", () => {
    const ranked = rankSpecies(species, site({ goals: ["water"] }));
    expect(byId(ranked, "pistacia-atlantica").score).toBeGreaterThan(byId(ranked, "platanus-orientalis").score);
  });

  it("prefers species native to the site's zone", () => {
    const ranked = rankSpecies(species, site());
    expect(byId(ranked, "celtis-caucasica").score).toBeGreaterThan(byId(ranked, "quercus-brantii").score);
  });

  it("puts excluded species last", () => {
    const ranked = rankSpecies(species, site({ soilDepth: "shallow" }));
    const firstExcluded = ranked.findIndex((r) => r.excluded);
    expect(ranked.slice(firstExcluded).every((r) => r.excluded)).toBe(true);
  });
});

describe("choosePalette", () => {
  it("returns a balanced palette with no excluded species", () => {
    const palette = choosePalette(rankSpecies(species, site()));
    const forms = palette.map((p) => p.species.form);
    expect(forms.filter((f) => f === "tree")).toHaveLength(4);
    expect(forms.filter((f) => f === "shrub")).toHaveLength(3);
    expect(forms.filter((f) => f === "groundcover")).toHaveLength(2);
    expect(palette.every((p) => !p.excluded)).toBe(true);
  });

  it("includes crop plants when agriculture is a goal", () => {
    const goals = ["agriculture"] as const;
    const palette = choosePalette(rankSpecies(species, site({ goals: [...goals] })), [...goals]);
    expect(palette.some((p) => p.species.crop)).toBe(true);
  });
});
