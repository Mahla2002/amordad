import type { Feature, Polygon } from "geojson";
import type { Blueprint, MonthlyClimate, PlantPlacement, SiteAssessment, Species, WateringMonth } from "./types";

type XY = [number, number];

/** Share of rainfall that plants can actually use (FAO rule of thumb for arid climates). */
export const EFFECTIVE_RAIN = 0.7;
/** Crop coefficient of a cool-season lawn, the usual comparison in Iranian cities. */
export const LAWN_KC = 0.8;
const MAX_CANDIDATES = 20000;

/** Local metric projection around a reference point; accurate enough for sites up to a few kilometres across. */
export function makeProjection([lon0, lat0]: XY) {
  const kx = 111320 * Math.cos((lat0 * Math.PI) / 180);
  const ky = 110540;
  return {
    toXY: ([lon, lat]: XY): XY => [(lon - lon0) * kx, (lat - lat0) * ky],
    toLonLat: ([x, y]: XY): XY => [lon0 + x / kx, lat0 + y / ky],
  };
}

function pointInRing([x, y]: XY, ring: XY[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function distToSegment([px, py]: XY, [ax, ay]: XY, [bx, by]: XY): number {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  const t = len2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2)) : 0;
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function distToRing(p: XY, ring: XY[]): number {
  let d = Infinity;
  for (let i = 0; i < ring.length - 1; i++) d = Math.min(d, distToSegment(p, ring[i], ring[i + 1]));
  return d;
}

interface Candidate {
  xy: XY;
  edge: number;
  /** 0..1, higher on the south and west of the site, where shade blocks the strongest sun (northern hemisphere). */
  sunSide: number;
}

function candidates(ring: XY[], step: number): Candidate[] {
  const xs = ring.map((p) => p[0]);
  const ys = ring.map((p) => p[1]);
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const w = maxX - minX || 1;
  const h = maxY - minY || 1;
  const areaBox = w * h;
  const s = Math.max(step, Math.sqrt(areaBox / MAX_CANDIDATES));
  const out: Candidate[] = [];
  for (let x = minX + s / 2; x < maxX; x += s) {
    for (let y = minY + s / 2; y < maxY; y += s) {
      const xy: XY = [x, y];
      if (!pointInRing(xy, ring)) continue;
      out.push({ xy, edge: distToRing(xy, ring), sunSide: ((maxY - y) / h + (maxX - x) / w) / 2 });
    }
  }
  return out;
}

const canopyArea = (s: Species) => Math.PI * (s.canopyDiameterM / 2) ** 2;

function placeLayer(
  cands: Candidate[],
  species: Species[],
  targetAreaM2: number,
  occupied: { xy: XY; r: number }[],
  avoidUnder: { xy: XY; r: number }[],
): { xy: XY; species: Species }[] {
  const placed: { xy: XY; species: Species }[] = [];
  if (!species.length) return placed;
  let covered = 0;
  let turn = 0;
  // Prefer the sun-facing side, then points nearer the edge so planting frames the space.
  const ordered = [...cands].sort((a, b) => b.sunSide - a.sunSide || a.edge - b.edge);
  for (const c of ordered) {
    if (covered >= targetAreaM2) break;
    const sp = species[turn % species.length];
    const r = sp.canopyDiameterM / 2;
    if (c.edge < Math.min(r * 0.5, 1.5)) continue;
    if (avoidUnder.some((o) => Math.hypot(o.xy[0] - c.xy[0], o.xy[1] - c.xy[1]) < o.r)) continue;
    if (occupied.some((o) => Math.hypot(o.xy[0] - c.xy[0], o.xy[1] - c.xy[1]) < (o.r + r) * 0.9)) continue;
    placed.push({ xy: c.xy, species: sp });
    occupied.push({ xy: c.xy, r });
    covered += canopyArea(sp);
    turn++;
  }
  return placed;
}

export function wateringSchedule(
  climate: MonthlyClimate[],
  species: Species[],
): WateringMonth[] {
  return climate.map((m) => {
    const litresPerPlant: Record<string, number> = {};
    for (const s of species) {
      const net = Math.max(0, m.et0Mm * s.cropCoefficient - EFFECTIVE_RAIN * m.precipitationMm);
      litresPerPlant[s.id] = Math.round(net * canopyArea(s));
    }
    const netDaily = Math.max(0, m.et0Mm - EFFECTIVE_RAIN * m.precipitationMm) / 30;
    const intervalDays = netDaily > 6 ? 7 : netDaily > 4 ? 10 : netDaily > 2 ? 14 : netDaily > 0.5 ? 21 : null;
    return { month: m.month, litresPerPlant, intervalDays };
  });
}

export function buildBlueprint(site: SiteAssessment, palette: Species[]): Blueprint {
  const proj = makeProjection(site.centroid);
  const ring = (site.boundary as Feature<Polygon>).geometry.coordinates[0].map((p) => proj.toXY(p as XY));
  const trees = palette.filter((s) => s.form === "tree");
  const shrubs = palette.filter((s) => s.form === "shrub");
  const ground = palette.filter((s) => s.form === "groundcover");
  const minDiam = Math.min(...palette.filter((s) => s.form !== "groundcover").map((s) => s.canopyDiameterM), 4);
  const cands = candidates(ring, Math.max(0.5, minDiam / 2));

  const treeTarget = (site.answers.goal === "shade" ? 0.5 : 0.35) * site.areaM2;
  const occupied: { xy: XY; r: number }[] = [];
  const treePlaced = placeLayer(cands, trees, treeTarget, occupied, []);
  const treeDiscs = treePlaced.map((t) => ({ xy: t.xy, r: t.species.canopyDiameterM / 2 }));
  const shrubPlaced = placeLayer(cands, shrubs, 0.15 * site.areaM2, occupied, treeDiscs);

  const placements: PlantPlacement[] = [...treePlaced, ...shrubPlaced].map((p) => ({
    speciesId: p.species.id,
    position: proj.toLonLat(p.xy),
    canopyRadiusM: p.species.canopyDiameterM / 2,
  }));

  const counts: Record<string, number> = {};
  for (const p of placements) counts[p.speciesId] = (counts[p.speciesId] ?? 0) + 1;
  // Groundcovers fill 15% of the site in open patches; count plants rather than placing each one.
  for (const g of ground) {
    counts[g.id] = Math.max(1, Math.round((0.15 * site.areaM2) / ground.length / canopyArea(g)));
  }

  const coveredM2 = placements.reduce((s, p) => s + Math.PI * p.canopyRadiusM ** 2, 0);
  const watering = wateringSchedule(site.climate, palette);
  const annualLitres = watering.reduce(
    (sum, m) => sum + palette.reduce((s, sp) => s + (m.litresPerPlant[sp.id] ?? 0) * (counts[sp.id] ?? 0), 0),
    0,
  );
  const lawnAnnualLitres = Math.round(
    site.climate.reduce(
      (s, m) => s + Math.max(0, m.et0Mm * LAWN_KC - EFFECTIVE_RAIN * m.precipitationMm) * site.areaM2,
      0,
    ),
  );

  return {
    placements,
    counts,
    canopyCoverPct: site.areaM2 ? Math.min(100, Math.round((coveredM2 / site.areaM2) * 100)) : 0,
    watering,
    annualLitres,
    lawnAnnualLitres,
  };
}
