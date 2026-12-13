import { area } from "@turf/turf";
import { describe, expect, it } from "vitest";
import { boundaryFromPoints, parseCoordinates } from "../plans";

describe("parseCoordinates", () => {
  it("reads lat, lon lines in Latin or Persian digits", () => {
    expect(parseCoordinates("35.7219, 51.3347\n35.7225 51.3360")).toEqual([
      [51.3347, 35.7219],
      [51.336, 35.7225],
    ]);
    expect(parseCoordinates("۳۵٫۷۲۱۹، ۵۱٫۳۳۴۷")).toEqual([[51.3347, 35.7219]]);
  });

  it("rejects malformed input", () => {
    expect(parseCoordinates("35.7")).toBeNull();
    expect(parseCoordinates("135, 51")).toBeNull();
    expect(parseCoordinates("")).toBeNull();
  });
});

describe("boundaryFromPoints", () => {
  it("makes a square of the requested size around a single point", () => {
    const b = boundaryFromPoints([[51.4, 35.7]], 50)!;
    expect(area(b)).toBeGreaterThan(2400);
    expect(area(b)).toBeLessThan(2600);
  });

  it("closes a polygon from three corners and refuses two", () => {
    const b = boundaryFromPoints([[51.4, 35.7], [51.401, 35.7], [51.401, 35.701]], 0)!;
    expect(b.geometry.coordinates[0]).toHaveLength(4);
    expect(boundaryFromPoints([[51.4, 35.7], [51.401, 35.7]], 0)).toBeNull();
  });
});
