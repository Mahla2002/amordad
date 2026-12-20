import type { Feature, Polygon } from "geojson";
import type { Blueprint, ExistingPlant, SiteAnswers, SiteAssessment } from "./types";

export interface SavedResult {
  site: SiteAssessment;
  paletteIds: string[];
  blueprint: Blueprint;
  /** Chosen plants and counts (null = suggested); missing in plans saved before v3. */
  items?: { speciesId: string; count: number | null }[];
  layout?: string;
  /** Design studio state (v4): purpose, priorities, sections, mix and hand edits. */
  studio?: {
    purposeId: string;
    custom: string;
    priorities: string[];
    split: string;
    concepts: string[];
    mix: { speciesId: string; count: number | null }[];
    edits: unknown[];
    seed: number;
    baseMix: { speciesId: string; count: number | null }[];
  };
}

export interface SavedPlan {
  id: string;
  name: string;
  savedAt: string;
  boundary: Feature<Polygon>;
  answers: SiteAnswers;
  existing: ExistingPlant[];
  result: SavedResult | null;
}

const KEY = "amordad.plans.v1";

export function loadPlans(): SavedPlan[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as SavedPlan[]) : [];
  } catch {
    return [];
  }
}

function write(plans: SavedPlan[]) {
  window.localStorage.setItem(KEY, JSON.stringify(plans));
}

/** Saves a plan, replacing any plan with the same id. Returns the updated list, newest first. */
export function savePlan(plan: SavedPlan): SavedPlan[] {
  const plans = [plan, ...loadPlans().filter((p) => p.id !== plan.id)];
  write(plans);
  return plans;
}

export function deletePlan(id: string): SavedPlan[] {
  const plans = loadPlans().filter((p) => p.id !== id);
  write(plans);
  return plans;
}

/** Parses "lat, lon" lines (Persian or Latin digits). Returns null when nothing usable is found. */
export function parseCoordinates(text: string): [number, number][] | null {
  const normal = text
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/٫/g, ".")
    .replace(/،/g, ",");
  const points: [number, number][] = [];
  for (const line of normal.split(/\n|;/)) {
    const nums = line.match(/-?\d+(?:\.\d+)?/g);
    if (!nums) continue;
    if (nums.length < 2) return null;
    const lat = Number(nums[0]);
    const lon = Number(nums[1]);
    if (Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
    points.push([lon, lat]);
  }
  return points.length ? points : null;
}

/** Builds a boundary from parsed points: a polygon for three or more, a square of the given side for one. */
export function boundaryFromPoints(points: [number, number][], sideM: number): Feature<Polygon> | null {
  let ring: [number, number][];
  if (points.length >= 3) ring = [...points, points[0]];
  else if (points.length === 1) {
    const [lon, lat] = points[0];
    const dLat = sideM / 2 / 110540;
    const dLon = sideM / 2 / (111320 * Math.cos((lat * Math.PI) / 180));
    ring = [
      [lon - dLon, lat - dLat],
      [lon + dLon, lat - dLat],
      [lon + dLon, lat + dLat],
      [lon - dLon, lat + dLat],
      [lon - dLon, lat - dLat],
    ];
  } else return null;
  return { type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [ring] } };
}

/** A unique id for a new saved plan. */
export function newPlanId(): string {
  return `plan-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}
