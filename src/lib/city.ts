import type { Bi, ZoneId } from "./types";

/**
 * My City: an illustrative model of urban heat, air pollution and tree cover on a regular grid.
 *
 * Each city lists named features (hot industrial or paved areas, cool parks and river corridors, pollution sources and
 * traffic corridors, green spaces) as Gaussian kernels around points or lines, plus a gentle north–south gradient
 * (cooler, greener foothills in Tehran, for example). Summing them gives a relative summer surface-temperature
 * anomaly (°C), a pollution index (0–100) and a tree-cover estimate (%). The patterns follow published Landsat and
 * monitoring studies in broad strokes, but the values are a demonstration layer, not measurements.
 */

type LonLat = [number, number];

export interface CityFeature {
  kind: "heat" | "cool" | "pollution" | "green";
  at?: LonLat;
  line?: LonLat[];
  /** Kernel radius in km. */
  r: number;
  /** Strength: °C for heat and cool, index points for pollution, cover percentage points for green. */
  w: number;
  name: Bi;
}

export interface City {
  id: string;
  name: Bi;
  zone: ZoneId;
  center: LonLat;
  zoom: number;
  outline: LonLat[];
  /** Change per 0.1° of latitude northwards. */
  gradient: { heat: number; cover: number; pollution: number };
  base: { cover: number; pollution: number };
  features: CityFeature[];
}

export interface Cell {
  id: string;
  center: LonLat;
  ring: LonLat[];
  /** Summer surface temperature relative to the city average, °C. */
  heat: number;
  /** Relative air pollution index, 0–100. */
  pollution: number;
  /** Estimated tree and shrub cover, %. */
  cover: number;
  /** Where new greenery would help most, 0–100. */
  priority: number;
}

export type Metric = "priority" | "heat" | "pollution" | "cover";

const KM_PER_DEG_LAT = 110.54;
const kmPerDegLon = (lat: number) => 111.32 * Math.cos((lat * Math.PI) / 180);

function distKm([lon, lat]: LonLat, [lon2, lat2]: LonLat) {
  const kx = kmPerDegLon((lat + lat2) / 2);
  return Math.hypot((lon - lon2) * kx, (lat - lat2) * KM_PER_DEG_LAT);
}

function distToSegKm(p: LonLat, a: LonLat, b: LonLat) {
  const kx = kmPerDegLon(p[1]);
  const [px, py] = [p[0] * kx, p[1] * KM_PER_DEG_LAT];
  const [ax, ay] = [a[0] * kx, a[1] * KM_PER_DEG_LAT];
  const [bx, by] = [b[0] * kx, b[1] * KM_PER_DEG_LAT];
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  const t = len2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2)) : 0;
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

export function featureDistKm(f: CityFeature, p: LonLat) {
  if (f.at) return distKm(p, f.at);
  let d = Infinity;
  const line = f.line ?? [];
  for (let i = 0; i < line.length - 1; i++) d = Math.min(d, distToSegKm(p, line[i], line[i + 1]));
  return d;
}

const kernel = (f: CityFeature, p: LonLat) => f.w * Math.exp(-((featureDistKm(f, p) / f.r) ** 2));

export function inPolygon([x, y]: LonLat, ring: LonLat[]) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Small deterministic texture so neighbouring blocks are not identical. */
const noise = (i: number, j: number) => {
  const s = Math.sin(i * 12.9898 + j * 78.233) * 43758.5453;
  return s - Math.floor(s) - 0.5;
};

export function cityGrid(city: City, stepKm = 0.6): Cell[] {
  const lats = city.outline.map((p) => p[1]);
  const lons = city.outline.map((p) => p[0]);
  const [minLat, maxLat, minLon, maxLon] = [Math.min(...lats), Math.max(...lats), Math.min(...lons), Math.max(...lons)];
  const dLat = stepKm / KM_PER_DEG_LAT;
  const dLon = stepKm / kmPerDegLon(city.center[1]);
  const raw: Omit<Cell, "priority">[] = [];
  for (let i = 0, lat = minLat + dLat / 2; lat < maxLat; lat += dLat, i++) {
    for (let j = 0, lon = minLon + dLon / 2; lon < maxLon; lon += dLon, j++) {
      const c: LonLat = [lon, lat];
      if (!inPolygon(c, city.outline)) continue;
      const north = (lat - city.center[1]) / 0.1;
      let heat = city.gradient.heat * north + noise(i, j) * 0.6;
      let pollution = city.base.pollution + city.gradient.pollution * north + noise(j, i) * 4;
      let cover = city.base.cover + city.gradient.cover * north + noise(i + 7, j) * 2;
      for (const f of city.features) {
        const k = kernel(f, c);
        if (f.kind === "heat") heat += k;
        else if (f.kind === "cool") heat -= k;
        else if (f.kind === "pollution") pollution += k;
        else cover += k;
      }
      // More cover means a little less heat even where no park is named.
      heat -= (cover - city.base.cover) * 0.03;
      const h = dLat / 2;
      const w = dLon / 2;
      raw.push({
        id: `${i}-${j}`,
        center: c,
        ring: [
          [lon - w, lat - h],
          [lon + w, lat - h],
          [lon + w, lat + h],
          [lon - w, lat + h],
          [lon - w, lat - h],
        ],
        heat,
        pollution: Math.max(0, Math.min(100, pollution)),
        cover: Math.max(1, Math.min(70, cover)),
      });
    }
  }
  const meanHeat = raw.reduce((s, c) => s + c.heat, 0) / Math.max(1, raw.length);
  for (const c of raw) c.heat = Math.round((c.heat - meanHeat) * 10) / 10;
  const range = (k: "heat" | "pollution" | "cover") => {
    const v = raw.map((c) => c[k]);
    return [Math.min(...v), Math.max(...v)] as const;
  };
  const [h0, h1] = range("heat");
  const [p0, p1] = range("pollution");
  const [c0, c1] = range("cover");
  const norm = (x: number, a: number, b: number) => (b > a ? (x - a) / (b - a) : 0);
  return raw.map((c) => ({
    ...c,
    pollution: Math.round(c.pollution),
    cover: Math.round(c.cover),
    priority: Math.round(
      100 * (0.4 * norm(c.heat, h0, h1) + 0.35 * norm(c.pollution, p0, p1) + 0.25 * (1 - norm(c.cover, c0, c1))),
    ),
  }));
}

export interface Hotspot {
  cell: Cell;
  /** The named place that best explains the hotspot. */
  name: Bi;
  /** Main reason: heat, pollution or lack of trees. */
  driver: "heat" | "pollution" | "cover";
}

/** The highest-priority places, at least `minKm` apart, each named after its strongest nearby feature. */
export function hotspots(city: City, cells: Cell[], n = 6, minKm = 2.5): Hotspot[] {
  const out: Hotspot[] = [];
  for (const c of [...cells].sort((a, b) => b.priority - a.priority)) {
    if (out.length >= n) break;
    if (out.some((h) => distKm(h.cell.center, c.center) < minKm)) continue;
    const name = nearestName(city, c.center);
    // One entry per named place, so the list points to different parts of the city.
    if (out.some((h) => h.name.en === name.en)) continue;
    out.push({ cell: c, name, driver: driverOf(c, cells) });
  }
  return out;
}

export function nearestName(city: City, p: LonLat, kinds: CityFeature["kind"][] = ["heat", "pollution"]): Bi {
  const ranked = city.features
    .filter((f) => kinds.includes(f.kind))
    .map((f) => ({ f, score: kernel(f, p) / Math.max(1e-6, Math.abs(f.w)) }))
    .sort((a, b) => b.score - a.score);
  return ranked[0]?.f.name ?? city.name;
}

export function driverOf(c: Cell, cells: Cell[]): Hotspot["driver"] {
  const pct = (k: "heat" | "pollution" | "cover") => {
    const v = cells.map((x) => x[k]).sort((a, b) => a - b);
    return v.findIndex((x) => x >= c[k]) / Math.max(1, v.length - 1);
  };
  const scores = { heat: pct("heat"), pollution: pct("pollution"), cover: 1 - pct("cover") };
  return (Object.entries(scores).sort((a, b) => b[1] - a[1])[0][0] as Hotspot["driver"]) ?? "heat";
}
