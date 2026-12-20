import { leafState, seasonOf, type LeafState } from "@/lib/calendar";
import { crops } from "@/lib/data";
import type { CrownShape, MonthlyClimate, Species } from "@/lib/types";

/** How a plant looks in a given month: leaf state, foliage, blossom and fruit colours. Shared by the plan and 3D views. */
export interface Look {
  state: LeafState;
  /** Foliage colour, or null when there are no leaves. */
  foliage: string | null;
  autumn: string | null;
  blossom: string | null;
  fruit: string | null;
  /** 0..1, how full the crown looks (thin when leaves are just opening or falling). */
  density: number;
}

const SILVER = new Set([
  "olea-europaea",
  "elaeagnus-angustifolia",
  "tamarix-ramosissima",
  "tamarix-aphylla",
  "hippophae-rhamnoides",
  "perovskia-abrotanoides",
  "artemisia-sieberi",
  "salvia-rosmarinus",
  "lavandula-angustifolia",
  "teucrium-polium",
  "populus-euphratica",
  "haloxylon-aphyllum",
]);

/** Leaf colour of the healthy plant in summer, varied by species so neighbours can be told apart. */
export function leafColor(s: Species): string {
  if (s.id.startsWith("citrus")) return "#2a6332";
  if (SILVER.has(s.id)) return "#7f9474";
  if (s.id === "phoenix-dactylifera") return "#5f7f48";
  if (s.phenology?.shape === "conical" || s.phenology?.shape === "columnar") return "#2b4f35";
  // A stable per-species hue shift so two deciduous trees are not the same green.
  const h = [...s.id].reduce((a, c) => (a * 33 + c.charCodeAt(0)) % 997, 5);
  const shift = ((h % 9) - 4) * 0.012;
  const base = s.leafHabit === "evergreen" ? (s.form === "tree" ? "#2f5b3a" : "#46714a") : s.form === "tree" ? "#3d7a3c" : "#5b8a48";
  return adjust(base, shift * 0.5, shift);
}

export function crownShape(s: Species): CrownShape {
  const shape = s.phenology?.shape ?? (s.form === "tree" ? "round" : "shrub");
  return s.form !== "tree" && !["vine", "shrub"].includes(shape) ? "shrub" : shape;
}

export function lookOf(s: Species, month: number, climate: MonthlyClimate[], age: number): Look {
  const state = leafState(s, month, climate);
  const ph = s.phenology;
  const blossom = ph?.blossom.includes(month) ? ph.blossomColor : null;
  const crop = s.crop ? crops[s.crop] : undefined;
  const bearing = crop ? age >= Math.max(1, crop.firstBearing) : age >= 5;
  const fruit = bearing && ph?.fruit.includes(month) ? ph.fruitColor : null;
  const prev = leafState(s, month === 1 ? 12 : month - 1, climate);
  const fresh = state === "leaf" && prev === "bare";
  const base = leafColor(s);
  if (state === "bare") return { state, foliage: null, autumn: null, blossom, fruit, density: 0 };
  if (state === "autumn") return { state, foliage: ph?.autumnColor ?? "#c9952f", autumn: ph?.autumnColor ?? "#c9952f", blossom: null, fruit, density: 0.8 };
  const winterDull = s.leafHabit === "evergreen" && seasonOf(month) === "winter";
  return {
    state,
    foliage: fresh ? "#8cbf5f" : winterDull ? adjust(base, 0, -0.06) : base,
    autumn: null,
    blossom,
    fruit,
    density: fresh ? (blossom ? 0.45 : 0.7) : 1,
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Colour helpers (HSL), without three.js so the plan view stays light.

function toHsl(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h / 6, s, l];
}

function fromHsl(h: number, s: number, l: number): string {
  const f = (n: number) => {
    const k = (n + h * 12) % 12;
    const a = s * Math.min(l, 1 - l);
    return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
  };
  return `#${[f(0), f(8), f(4)].map((x) => x.toString(16).padStart(2, "0")).join("")}`;
}

/** Shifts hue (turns) and lightness of a hex colour. */
export function adjust(hex: string, dh: number, dl: number): string {
  const [h, s, l] = toHsl(hex);
  return fromHsl((h + dh + 1) % 1, s, Math.max(0, Math.min(1, l + dl)));
}

export const hashOf = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 2147483647, 7);

export function seeded(start: number) {
  let seed = Math.max(1, Math.floor(start) % 2147483646);
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}
