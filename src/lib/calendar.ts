import type { MonthlyClimate, PlantingType, Species } from "./types";

/**
 * Planting calendar. Each species has a planting rule (dormant bare-root, spring or autumn container planting,
 * frost-tender, warm- or cool-season annual, autumn-sown grain, summer corm, desert winter planting).
 * The rule is applied to a site's monthly climate, so the same species gets different months in Tabriz and Ahvaz.
 */

const at = (c: MonthlyClimate[], m: number) => c[(((m - 1) % 12) + 12) % 12];
const mean = (m: MonthlyClimate) => (m.meanMaxTempC + m.meanMinTempC) / 2;

/** Months 1–12 in which the species is best planted at a site with this climate. */
export function plantingMonths(s: Species, climate: MonthlyClimate[]): number[] {
  const type = s.planting.type;
  const n = s.planting.seasonMonths ?? 4;
  const months = Array.from({ length: 12 }, (_, i) => i + 1);
  const coldestMin = Math.min(...climate.map((m) => m.meanMinTempC));
  let out: number[];
  switch (type) {
    case "dormant":
      // Leafless, soil not frozen, before buds swell: late autumn to early spring.
      out = months.filter((m) => {
        const c = at(climate, m);
        return [10, 11, 12, 1, 2, 3, 4].includes(m) && c.meanMinTempC >= -2 && c.meanMaxTempC <= 20;
      });
      break;
    case "spring_autumn":
      out = months.filter((m) => {
        const c = at(climate, m);
        return c.meanMinTempC >= 2 && c.meanMaxTempC >= 12 && c.meanMaxTempC <= 28;
      });
      break;
    case "tender":
      // After frost risk, before heat; in frosty climates only in the first half of the year.
      out = months.filter((m) => {
        const c = at(climate, m);
        if (coldestMin < 4 && m > 6) return false;
        return c.meanMinTempC >= 8 && c.meanMaxTempC <= 33;
      });
      break;
    case "warm_annual":
      // The plant needs n frost-free months that are not extremely hot, starting from a mild month.
      out = months.filter((m) => {
        if (at(climate, m).meanMaxTempC > 34) return false;
        for (let k = 0; k < n; k++) {
          const c = at(climate, m + k);
          if (c.meanMinTempC < 7 || c.meanMaxTempC > 39) return false;
        }
        return true;
      });
      break;
    case "cool_annual":
      out = months.filter((m) => {
        const c0 = at(climate, m);
        if (c0.meanMaxTempC < 10 || c0.meanMaxTempC > 26 || c0.meanMinTempC < -2) return false;
        for (let k = 0; k < n; k++) {
          const c = at(climate, m + k);
          if (c.meanMaxTempC > 31 || c.meanMinTempC < -8) return false;
        }
        return true;
      });
      break;
    case "autumn_sown":
      out = months.filter((m) => {
        const c = at(climate, m);
        return [9, 10, 11, 12, 1].includes(m) && c.meanMaxTempC >= 12 && c.meanMaxTempC <= 26;
      });
      break;
    case "corm":
      out = [6, 7, 8, 9];
      break;
    case "desert":
      out = months.filter((m) => {
        const c = at(climate, m);
        return [11, 12, 1, 2, 3].includes(m) && c.meanMinTempC >= -4 && c.meanMaxTempC <= 22;
      });
      break;
  }
  if (out.length || s.annual) return out;
  // Woody plants can always be planted somewhere in the year: fall back to the two mildest months.
  return [...months].sort((a, b) => Math.abs(mean(at(climate, a)) - 14) - Math.abs(mean(at(climate, b)) - 14)).slice(0, 2).sort((a, b) => a - b);
}

/** Months an annual crop stands in the field when planted in the first suitable month; all months for perennials. */
export function growingMonths(s: Species, climate: MonthlyClimate[]): number[] {
  if (!s.annual) return Array.from({ length: 12 }, (_, i) => i + 1);
  const start = firstStart(plantingMonths(s, climate));
  if (start == null) return [];
  const n = s.planting.seasonMonths ?? 4;
  return Array.from({ length: n }, (_, k) => ((start - 1 + k) % 12) + 1);
}

/** The first month of the longest run of consecutive planting months (wrapping around the year). */
function firstStart(months: number[]): number | null {
  if (!months.length) return null;
  const set = new Set(months);
  return months.find((m) => !set.has(m === 1 ? 12 : m - 1)) ?? months[0];
}

/** Groups months into readable runs, for example [11, 12, 1, 2] → [[11, 2]]. */
export function monthRuns(months: number[]): [number, number][] {
  if (!months.length) return [];
  if (months.length === 12) return [[1, 12]];
  const set = new Set(months);
  const starts = months.filter((m) => !set.has(m === 1 ? 12 : m - 1)).sort((a, b) => a - b);
  return starts.map((start) => {
    let end = start;
    while (set.has(end === 12 ? 1 : end + 1) && (end === 12 ? 1 : end + 1) !== start) end = end === 12 ? 1 : end + 1;
    return [start, end] as [number, number];
  });
}

export type Season = "spring" | "summer" | "autumn" | "winter";
export function seasonOf(month: number): Season {
  return month >= 3 && month <= 5 ? "spring" : month >= 6 && month <= 8 ? "summer" : month >= 9 && month <= 11 ? "autumn" : "winter";
}

/** Seasons in which planting is recommended, in calendar order starting with spring. */
export function plantingSeasons(months: number[]): Season[] {
  const order: Season[] = ["spring", "summer", "autumn", "winter"];
  const set = new Set(months.map(seasonOf));
  return order.filter((s) => set.has(s));
}

export type LeafState = "leaf" | "autumn" | "bare";

/**
 * Leaf state of a deciduous plant in a given month, from the site's temperatures: in leaf once the monthly mean passes
 * about 10 °C in spring, autumn colour in the first cool months of autumn, bare in winter.
 */
export function leafState(s: Species, month: number, climate: MonthlyClimate[]): LeafState {
  if (s.leafHabit !== "deciduous") return "leaf";
  const t = mean(at(climate, month));
  const autumnHalf = month >= 8;
  if (autumnHalf) {
    if (t >= 16) return "leaf";
    if (t >= 7) return "autumn";
    return "bare";
  }
  return t >= 10 ? "leaf" : "bare";
}

export const PLANTING_TYPES: PlantingType[] = [
  "dormant",
  "spring_autumn",
  "tender",
  "warm_annual",
  "cool_annual",
  "autumn_sown",
  "corm",
  "desert",
];
