import { describe, expect, it } from "vitest";
import { FALLBACK_CLIMATE } from "../assessment";
import { isInIran, koppen, nearestZone } from "../climate";

describe("koppen", () => {
  it("classifies reference cities as expected", () => {
    expect(koppen(FALLBACK_CLIMATE.central)).toBe("BSk"); // Tehran
    expect(koppen(FALLBACK_CLIMATE.khuzestan)).toBe("BWh"); // Ahvaz
    expect(koppen(FALLBACK_CLIMATE.gulf)).toBe("BWh"); // Bandar Abbas
    expect(koppen(FALLBACK_CLIMATE.hyrcanian)).toMatch(/^C[fs]a$/); // Rasht
    expect(koppen(FALLBACK_CLIMATE.zagros)).toMatch(/^(Csa|BSk)$/); // Khorramabad
  });
});

describe("nearestZone", () => {
  it("finds the zone of well-known places", () => {
    expect(nearestZone(35.7, 51.4).zone).toBe("central"); // Tehran
    expect(nearestZone(37.3, 49.6).zone).toBe("hyrcanian"); // Rasht
    expect(nearestZone(31.3, 48.7).zone).toBe("khuzestan"); // Ahvaz
    expect(nearestZone(27.2, 56.3).zone).toBe("gulf"); // Bandar Abbas
    expect(nearestZone(31.9, 54.4).zone).toBe("deserts"); // Yazd
  });
});

describe("isInIran", () => {
  it("separates Iran from its neighbours", () => {
    expect(isInIran(35.7, 51.4)).toBe(true);
    expect(isInIran(33.3, 44.4)).toBe(false); // Baghdad
    expect(isInIran(25.2, 55.3)).toBe(false); // Dubai
  });
});
