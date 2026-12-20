import { canopyArea, distToLine, EFFECTIVE_RAIN, LAWN_KC, makeProjection, plantArea, pointInRing, wateringSchedule } from "./blueprint";
import { maxMultiple, plantMonthlyM3, plotRing, shapeOf } from "./analysis";
import { conflicts, purposeFit, type ConceptId, type Purpose } from "./purposes";
import { waterKnown } from "./recommend";
import type { Blueprint, PlantPlacement, SiteAssessment, Species } from "./types";

/**
 * Design engine. A design is built per section of the plot: each section gets a concept (natural, geometric,
 * orchard…), a framework of paths, open space, seats and beds from the purpose and concept, and plants placed with a
 * spatial hash so that even a few hectares take milliseconds. Hand edits are applied on top by plant id.
 */

export type XY = [number, number];

export type Role = "canopy" | "accent" | "screen" | "fruit" | "shrub" | "ground" | "bed";
export type Split = "whole" | "halves" | "thirds" | "quarters";
export const SPLITS: Split[] = ["whole", "halves", "thirds", "quarters"];

export interface MixItem {
  speciesId: string;
  /** Plants (woody) or bed area in m² (groundcovers and crops); null = let the concept decide. */
  count: number | null;
}

export type Edit =
  | { op: "add"; id: string; speciesId: string; xy: XY }
  | { op: "remove"; id: string }
  | { op: "move"; id: string; xy: XY }
  | { op: "replace"; id: string; speciesId: string };

export interface DesignPlant {
  id: string;
  speciesId: string;
  xy: XY;
  r: number;
  section: number;
  role: Role;
  manual?: boolean;
}

export type ElementKind = "path" | "lawn" | "plaza" | "play" | "sport" | "seat" | "bed" | "hedge" | "focal";
export interface DesignElement {
  kind: ElementKind;
  section: number;
  poly?: XY[];
  line?: XY[];
  widthM?: number;
  xy?: XY;
  angle?: number;
  speciesId?: string;
}

export interface SectionPlan {
  index: number;
  ring: XY[];
  areaM2: number;
  concept: ConceptId;
}

export interface Design {
  sections: SectionPlan[];
  plants: DesignPlant[];
  elements: DesignElement[];
  /** Woody plants per species. */
  counts: Record<string, number>;
  /** Bed area per groundcover or crop species, m². */
  bedsM2: Record<string, number>;
  coverPct: number;
  /** Gross irrigation per month, m³, at maturity. */
  monthlyM3: number[];
  /** Share kept when automatic counts were cut to fit the water (1 = no cut). */
  waterScale: number;
  /** True when the person's own counts need more water than the sources give. */
  overWater: boolean;
  ms: number;
}

export interface DesignInput {
  site: SiteAssessment;
  purpose: Purpose;
  split: Split;
  concepts: ConceptId[];
  mix: MixItem[];
  species: Map<string, Species>;
  obstacles?: { xy: XY; r: number }[];
  edits?: Edit[];
  seed?: number;
}

// ---------------------------------------------------------------------------------------------------------------
// Geometry helpers

export function ringArea(ring: XY[]): number {
  let a = 0;
  for (let i = 0; i < ring.length - 1; i++) a += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1];
  return Math.abs(a / 2);
}

export function ringCentroid(ring: XY[]): XY {
  let a = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < ring.length - 1; i++) {
    const f = ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1];
    a += f;
    cx += (ring[i][0] + ring[i + 1][0]) * f;
    cy += (ring[i][1] + ring[i + 1][1]) * f;
  }
  if (Math.abs(a) < 1e-9) {
    const pts = ring.slice(0, -1);
    return [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length];
  }
  return [cx / (3 * a), cy / (3 * a)];
}

const closeRing = (pts: XY[]): XY[] => (pts.length && (pts[0][0] !== pts[pts.length - 1][0] || pts[0][1] !== pts[pts.length - 1][1]) ? [...pts, pts[0]] : pts);

/** Keeps the part of a ring where dot(p, n) <= d (Sutherland–Hodgman against one half-plane). */
function clipHalf(ring: XY[], n: XY, d: number): XY[] {
  const pts = ring.slice(0, -1);
  const out: XY[] = [];
  const inside = (p: XY) => p[0] * n[0] + p[1] * n[1] <= d + 1e-9;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const ia = inside(a);
    const ib = inside(b);
    if (ia) out.push(a);
    if (ia !== ib) {
      const da = a[0] * n[0] + a[1] * n[1] - d;
      const db = b[0] * n[0] + b[1] * n[1] - d;
      const t = da / (da - db);
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  }
  return out.length >= 3 ? closeRing(out) : [];
}

export interface Frame {
  o: XY;
  u: XY;
  v: XY;
  toLocal: (p: XY) => XY;
  toWorld: (p: XY) => XY;
}

export function frameOf(ring: XY[]): Frame {
  const shape = shapeOf(ring, ringArea(ring));
  const ang = ((90 - shape.bearingDeg) * Math.PI) / 180;
  const u: XY = [Math.cos(ang), Math.sin(ang)];
  const v: XY = [-u[1], u[0]];
  const o = ringCentroid(ring);
  return {
    o,
    u,
    v,
    toLocal: ([x, y]) => [(x - o[0]) * u[0] + (y - o[1]) * u[1], (x - o[0]) * v[0] + (y - o[1]) * v[1]],
    toWorld: ([a, b]) => [o[0] + a * u[0] + b * v[0], o[1] + a * u[1] + b * v[1]],
  };
}

function localBounds(ring: XY[], f: Frame) {
  let minA = Infinity, maxA = -Infinity, minB = Infinity, maxB = -Infinity;
  for (const p of ring) {
    const [a, b] = f.toLocal(p);
    minA = Math.min(minA, a);
    maxA = Math.max(maxA, a);
    minB = Math.min(minB, b);
    maxB = Math.max(maxB, b);
  }
  return { minA, maxA, minB, maxB };
}

/** Splits the plot along its long axis (and across it for quarters). */
export function splitRing(ring: XY[], split: Split): XY[][] {
  if (split === "whole") return [ring];
  const f = frameOf(ring);
  const { minA, maxA, minB, maxB } = localBounds(ring, f);
  const cut = (r: XY[], axis: XY, lo: number, hi: number) => {
    const n = axis;
    const dot = (p: XY) => p[0] * n[0] + p[1] * n[1];
    const base = dot(f.o);
    let out = clipHalf(r, n, base + hi);
    if (out.length) out = clipHalf(out, [-n[0], -n[1]], -(base + lo));
    return out;
  };
  const parts = (k: number, axis: XY, lo: number, hi: number, r: XY[]) =>
    Array.from({ length: k }, (_, i) => cut(r, axis, lo + ((hi - lo) * i) / k, lo + ((hi - lo) * (i + 1)) / k));
  let out: XY[][];
  if (split === "quarters") out = parts(2, f.u, minA, maxA, ring).flatMap((r) => (r.length ? parts(2, f.v, minB, maxB, r) : []));
  else out = parts(split === "halves" ? 2 : 3, f.u, minA, maxA, ring);
  return out.filter((r) => r.length && ringArea(r) > 1);
}

const scaleRing = (ring: XY[], c: XY, k: number): XY[] => ring.map(([x, y]) => [c[0] + (x - c[0]) * k, c[1] + (y - c[1]) * k]);

function chaikin(ring: XY[], iter = 2): XY[] {
  let pts = ring.slice(0, -1);
  for (let k = 0; k < iter; k++) {
    const next: XY[] = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      next.push([0.75 * a[0] + 0.25 * b[0], 0.75 * a[1] + 0.25 * b[1]], [0.25 * a[0] + 0.75 * b[0], 0.25 * a[1] + 0.75 * b[1]]);
    }
    pts = next;
  }
  return closeRing(pts);
}

function rectLocal(f: Frame, a0: number, a1: number, b0: number, b1: number): XY[] {
  return closeRing([f.toWorld([a0, b0]), f.toWorld([a1, b0]), f.toWorld([a1, b1]), f.toWorld([a0, b1])]);
}

function ellipseLocal(f: Frame, ca: number, cb: number, ra: number, rb: number, n = 28): XY[] {
  return closeRing(Array.from({ length: n }, (_, i) => f.toWorld([ca + ra * Math.cos((i / n) * 2 * Math.PI), cb + rb * Math.sin((i / n) * 2 * Math.PI)])));
}

function polylineLength(line: XY[]) {
  let l = 0;
  for (let i = 0; i < line.length - 1; i++) l += Math.hypot(line[i + 1][0] - line[i][0], line[i + 1][1] - line[i][1]);
  return l;
}

/** Points every `step` m along a polyline with the direction there. */
function along(line: XY[], step: number, start = step / 2): { p: XY; dir: XY }[] {
  const out: { p: XY; dir: XY }[] = [];
  let carry = start;
  for (let i = 0; i < line.length - 1; i++) {
    const a = line[i];
    const b = line[i + 1];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len < 1e-9) continue;
    const dir: XY = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
    let t = carry;
    while (t <= len) {
      out.push({ p: [a[0] + dir[0] * t, a[1] + dir[1] * t], dir });
      t += step;
    }
    carry = t - len;
  }
  return out;
}

function mulberry(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Spatial hash of placed crowns

class DiscHash {
  private cells = new Map<string, number[]>();
  items: { xy: XY; r: number; tree: boolean }[] = [];
  maxR = 0;
  constructor(private size: number) {}
  private key(x: number, y: number) {
    return `${Math.floor(x / this.size)},${Math.floor(y / this.size)}`;
  }
  add(xy: XY, r: number, tree: boolean) {
    const i = this.items.push({ xy, r, tree }) - 1;
    const k = this.key(xy[0], xy[1]);
    const list = this.cells.get(k);
    if (list) list.push(i);
    else this.cells.set(k, [i]);
    this.maxR = Math.max(this.maxR, r);
  }
  /** True if a crown of radius r at xy keeps `k × (r + other)` from every crown (shrubs: from shrubs; trees' centres). */
  free(xy: XY, r: number, k: number, tree: boolean): boolean {
    const reach = (r + this.maxR) * Math.max(k, 1);
    const c = Math.ceil(reach / this.size);
    const cx = Math.floor(xy[0] / this.size);
    const cy = Math.floor(xy[1] / this.size);
    for (let i = cx - c; i <= cx + c; i++) {
      for (let j = cy - c; j <= cy + c; j++) {
        const list = this.cells.get(`${i},${j}`);
        if (!list) continue;
        for (const idx of list) {
          const o = this.items[idx];
          const d = Math.hypot(o.xy[0] - xy[0], o.xy[1] - xy[1]);
          // A shrub may sit at the edge of a tree's crown but not near its trunk.
          const need = tree === o.tree ? (o.r + r) * k : tree ? o.r + r * 0.6 : o.r * 0.6 + r;
          if (d < need) return false;
        }
      }
    }
    return true;
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Roles and concepts

export function roleOf(s: Species): Role {
  if (s.form === "crop") return "bed";
  if (s.form === "groundcover") return "ground";
  if (s.crop && (s.form === "tree" || s.form === "shrub")) return "fruit";
  if (s.form === "shrub") return s.leafHabit === "evergreen" ? "screen" : "shrub";
  if (s.leafHabit === "evergreen" && (s.phenology.shape === "conical" || s.phenology.shape === "columnar")) return "screen";
  if (s.phenology.blossomColor && s.canopyDiameterM <= 7) return "accent";
  return "canopy";
}

const woody = (r: Role) => r !== "bed" && r !== "ground";

interface ConceptSpec {
  /** Target canopy cover of the plantable area. */
  cover: number;
  /** Relative weight of each role in this concept. */
  roles: Partial<Record<Role, number>>;
  /** Share of the section given to beds (crops and groundcovers). */
  beds: number;
  /** Crown separation factor (1 = crowns touch). */
  packing: number;
}

export const CONCEPT_SPECS: Record<ConceptId, ConceptSpec> = {
  natural: { cover: 0.4, roles: { canopy: 3, accent: 2, screen: 1, fruit: 1, shrub: 2, ground: 1 }, beds: 0.08, packing: 0.85 },
  geometric: { cover: 0.35, roles: { canopy: 3, accent: 1.5, screen: 2, fruit: 1, shrub: 1.5, ground: 0.5 }, beds: 0.06, packing: 1 },
  mixedOrchard: { cover: 0.6, roles: { fruit: 5, canopy: 0.5, accent: 0.5, shrub: 1, screen: 1 }, beds: 0, packing: 1 },
  decorative: { cover: 0.3, roles: { accent: 4, canopy: 1, screen: 1.5, shrub: 3, ground: 3, fruit: 0.5 }, beds: 0.15, packing: 0.95 },
  productive: { cover: 0.25, roles: { fruit: 4, shrub: 1, bed: 5, canopy: 0.3 }, beds: 0.35, packing: 1 },
  shade: { cover: 0.6, roles: { canopy: 5, accent: 1, screen: 1, fruit: 0.5, shrub: 1 }, beds: 0.03, packing: 0.9 },
  walking: { cover: 0.4, roles: { canopy: 4, accent: 2, screen: 1, shrub: 1.5, ground: 1, fruit: 0.5 }, beds: 0.06, packing: 0.95 },
  modern: { cover: 0.32, roles: { canopy: 3, screen: 2, accent: 1, shrub: 1, ground: 2 }, beds: 0.12, packing: 1 },
  biodiversity: { cover: 0.5, roles: { canopy: 2, accent: 2, screen: 1.5, fruit: 1.5, shrub: 3, ground: 2 }, beds: 0.1, packing: 0.8 },
};

/** Splits a polyline into the runs that lie inside a ring (sampled every 0.5 m, straight stretches merged). */
function clipLine(line: XY[], ring: XY[]): XY[][] {
  const runs: XY[][] = [];
  let cur: XY[] = [];
  const flush = () => {
    if (cur.length > 1) runs.push(simplify(cur));
    cur = [];
  };
  for (let i = 0; i < line.length - 1; i++) {
    const [a, b] = [line[i], line[i + 1]];
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.5));
    for (let k = i === 0 ? 0 : 1; k <= n; k++) {
      const p: XY = [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n];
      if (pointInRing(p, ring)) cur.push(p);
      else flush();
    }
  }
  flush();
  return runs;
}

/** Drops points that lie on a straight line between their neighbours. */
function simplify(pts: XY[]): XY[] {
  const out: XY[] = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const [a, b, c] = [out[out.length - 1], pts[i], pts[i + 1]];
    const cross = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
    if (Math.abs(cross) > 1e-3) out.push(b);
  }
  out.push(pts[pts.length - 1]);
  return out;
}

// ---------------------------------------------------------------------------------------------------------------
// Framework: open space, paths, seats

interface Framework {
  open: XY[][];
  paths: { line: XY[]; widthM: number }[];
  beds: XY[][];
  elements: DesignElement[];
}

function framework(ring: XY[], f: Frame, idx: number, concept: ConceptId, purpose: Purpose, isMain: boolean): Framework {
  const prof = purpose.profile;
  const { minA, maxA, minB, maxB } = localBounds(ring, f);
  const L = maxA - minA;
  const W = maxB - minB;
  const ca = (minA + maxA) / 2;
  const cb = (minB + maxB) / 2;
  const c = f.toWorld([ca, cb]);
  const area = ringArea(ring);
  const fw: Framework = { open: [], paths: [], beds: [], elements: [] };
  // Paths and open space shrink on small plots so they leave room to plant (full size from about 2,000 m²).
  const scale = Math.min(1, Math.max(0.45, Math.sqrt(area) / 45));
  const w = Math.max(1, (prof.pathWidthM || 1.5) * scale);
  const small = area < 150;

  // Open space: the purpose's share, shaped by the concept. Productive concepts keep only what the purpose insists on.
  let openShare = prof.open * (0.6 + 0.4 * scale);
  if (concept === "mixedOrchard" || concept === "productive") openShare = prof.openKind === "play" || prof.openKind === "sport" ? prof.open : 0;
  if (concept === "shade") openShare *= 0.8;
  if (!isMain && (prof.openKind === "play" || prof.openKind === "sport")) openShare *= 0.4;
  if (openShare > 0.02 && !small) {
    const k = Math.sqrt(openShare);
    let poly: XY[];
    if (concept === "geometric" || concept === "modern" || prof.openKind === "plaza" || prof.openKind === "sport")
      poly = rectLocal(f, ca - (L * k) / 2, ca + (L * k) / 2, cb - (W * k) / 2, cb + (W * k) / 2);
    else if (concept === "decorative") poly = ellipseLocal(f, ca, cb, (L * k) / 2, (W * k) / 2);
    else poly = chaikin(scaleRing(ring, c, k), 3);
    fw.open.push(poly);
    fw.elements.push({ kind: prof.openKind === "none" ? "lawn" : prof.openKind, section: idx, poly });
  }

  // Paths by concept, or by the purpose when it needs a specific circulation.
  const style =
    prof.paths === "none"
      ? "none"
      : concept === "geometric"
        ? "cross"
        : concept === "walking" || concept === "shade"
          ? "loop"
          : concept === "natural" || concept === "biodiversity"
            ? "meander"
            : concept === "modern"
              ? "grid"
              : concept === "decorative"
                ? "axisRing"
                : concept === "mixedOrchard"
                  ? "lane"
                  : concept === "productive"
                    ? "beds"
                    : prof.paths;
  const pw = concept === "biodiversity" ? Math.min(w, 1.5) : concept === "mixedOrchard" ? Math.max(3 * scale, w) : w;
  const add = (line: XY[], width = pw) => fw.paths.push({ line, widthM: width });
  if (!small && style !== "none") {
    if (style === "cross") {
      add([f.toWorld([minA - 1, cb]), f.toWorld([maxA + 1, cb])]);
      add([f.toWorld([ca, minB - 1]), f.toWorld([ca, maxB + 1])]);
    } else if (style === "loop") {
      // On small plots the loop hugs the lawn, leaving a wider planting band along the boundary.
      const inner = fw.open.length ? Math.sqrt(openShare) + 0.08 : 0.4;
      add(chaikin(scaleRing(ring, c, Math.max(inner, 0.68 - (1 - scale) * 0.3)), 3));
    } else if (style === "meander") {
      const n = 24;
      const amp = W * 0.18;
      add(Array.from({ length: n + 1 }, (_, i) => {
        const a = minA - 1 + ((L + 2) * i) / n;
        return f.toWorld([a, cb + amp * Math.sin((i / n) * Math.PI * 2.2)]);
      }));
    } else if (style === "grid") {
      const nA = Math.max(1, Math.round(L / 30));
      for (let i = 1; i <= nA; i++) {
        const a = minA + (L * i) / (nA + 1);
        add([f.toWorld([a, minB - 1]), f.toWorld([a, maxB + 1])]);
      }
      add([f.toWorld([minA - 1, cb]), f.toWorld([maxA + 1, cb])]);
    } else if (style === "axisRing") {
      add([f.toWorld([minA - 1, cb]), f.toWorld([maxA + 1, cb])]);
      add(ellipseLocal(f, ca, cb, L * 0.3, W * 0.3, 32));
    } else if (style === "lane") {
      // A service lane only where machines need one; a small orchard is worked on foot between the rows.
      if (area >= 1500) add([f.toWorld([minA - 1, cb]), f.toWorld([maxA + 1, cb])], Math.max(3, w));
    } else if (style === "beds") {
      // Bed blocks with 1 m paths between them in the sunny (south) part; trees go north.
      const pathW = purpose.beds?.pathM ?? 1;
      const bedW = purpose.beds?.widthM ?? 1.2;
      const southFirst = f.v[1] >= 0 ? 1 : -1;
      const b0 = southFirst > 0 ? minB + 1 : maxB - 1;
      const depth = W * (purpose.beds?.share ?? Math.min(0.6, CONCEPT_SPECS.productive.beds * 1.7));
      const rows = Math.max(1, Math.floor(depth / (bedW + pathW)));
      for (let r = 0; r < rows; r++) {
        const s = b0 + southFirst * r * (bedW + pathW);
        const e = s + southFirst * bedW;
        const bed = rectLocal(f, minA + 1, maxA - 1, Math.min(s, e), Math.max(s, e));
        fw.beds.push(bed);
      }
      add([f.toWorld([ca, minB - 1]), f.toWorld([ca, maxB + 1])], pathW);
    } else if (style === "edge") {
      add(scaleRing(ring, c, 0.92));
    } else if (style === "axis") {
      add([f.toWorld([minA - 1, cb]), f.toWorld([maxA + 1, cb])]);
    }
  }
  // Keep only the parts of each path inside the plot, so paths stop at the boundary in the plan and in 3D.
  fw.paths = fw.paths.flatMap((p) => clipLine(p.line, ring).map((line) => ({ line, widthM: p.widthM })));
  for (const p of fw.paths) fw.elements.push({ kind: "path", section: idx, line: p.line, widthM: p.widthM });

  // Focal point for decorative and geometric gardens.
  if ((concept === "decorative" || concept === "geometric") && !small && !fw.open.length)
    fw.elements.push({ kind: "focal", section: idx, xy: c });

  // Seats along paths, facing them, every ~18 m.
  if (prof.seating && fw.paths.length && concept !== "mixedOrchard" && concept !== "productive") {
    for (const p of fw.paths) {
      for (const { p: at, dir } of along(p.line, 18, 9)) {
        const off = p.widthM / 2 + 0.6;
        const xy: XY = [at[0] - dir[1] * off, at[1] + dir[0] * off];
        if (!pointInRing(xy, ring) || distToLine(xy, ring) < 1) continue;
        fw.elements.push({ kind: "seat", section: idx, xy, angle: Math.atan2(dir[1], dir[0]) });
      }
    }
  }
  return fw;
}

// ---------------------------------------------------------------------------------------------------------------
// Placement within a section

interface SectionCtx {
  idx: number;
  ring: XY[];
  f: Frame;
  fw: Framework;
  hash: DiscHash;
  edgeClear: number;
  rand: () => number;
  purpose: Purpose;
  concept: ConceptId;
}

function blocked(ctx: SectionCtx, xy: XY, r: number): boolean {
  if (!pointInRing(xy, ctx.ring)) return true;
  if (distToLine(xy, ctx.ring) < Math.max(ctx.edgeClear, Math.min(r * 0.5, 1.5))) return true;
  for (const o of ctx.fw.open) if (pointInRing(xy, o)) return true;
  for (const p of ctx.fw.paths) if (distToLine(xy, p.line) < p.widthM / 2 + Math.max(0.6, r * 0.45)) return true;
  for (const b of ctx.fw.beds) if (pointInRing(xy, b)) return true;
  for (const e of ctx.fw.elements) if (e.kind === "seat" && e.xy && Math.hypot(e.xy[0] - xy[0], e.xy[1] - xy[1]) < 1.2) return true;
  return false;
}

/** Bridson Poisson-disc points with a minimum distance, inside the section bounds. */
function poisson(ctx: SectionCtx, minD: number, max = 60000): XY[] {
  const { minA, maxA, minB, maxB } = localBounds(ctx.ring, ctx.f);
  const cell = minD / Math.SQRT2;
  const gw = Math.ceil((maxA - minA) / cell) + 1;
  const gh = Math.ceil((maxB - minB) / cell) + 1;
  if (gw * gh > 4e6) return [];
  const grid = new Int32Array(gw * gh).fill(-1);
  const pts: XY[] = [];
  const active: number[] = [];
  const put = (p: XY) => {
    const i = pts.push(p) - 1;
    grid[Math.floor((p[1] - minB) / cell) * gw + Math.floor((p[0] - minA) / cell)] = i;
    active.push(i);
  };
  put([minA + ctx.rand() * (maxA - minA), minB + ctx.rand() * (maxB - minB)]);
  while (active.length && pts.length < max) {
    const ai = Math.floor(ctx.rand() * active.length);
    const base = pts[active[ai]];
    let ok = false;
    for (let k = 0; k < 20; k++) {
      const ang = ctx.rand() * Math.PI * 2;
      const rad = minD * (1 + ctx.rand());
      const p: XY = [base[0] + Math.cos(ang) * rad, base[1] + Math.sin(ang) * rad];
      if (p[0] < minA || p[0] > maxA || p[1] < minB || p[1] > maxB) continue;
      const gx = Math.floor((p[0] - minA) / cell);
      const gy = Math.floor((p[1] - minB) / cell);
      let far = true;
      for (let y = Math.max(0, gy - 2); y <= Math.min(gh - 1, gy + 2) && far; y++)
        for (let x = Math.max(0, gx - 2); x <= Math.min(gw - 1, gx + 2); x++) {
          const j = grid[y * gw + x];
          if (j >= 0 && Math.hypot(pts[j][0] - p[0], pts[j][1] - p[1]) < minD) {
            far = false;
            break;
          }
        }
      if (far) {
        put(p);
        ok = true;
        break;
      }
    }
    if (!ok) active.splice(ai, 1);
  }
  return pts.map((p) => ctx.f.toWorld(p)).filter((p) => pointInRing(p, ctx.ring));
}

interface Want {
  s: Species;
  role: Role;
  n: number;
}

/** Places plants on candidate points in order, giving each point to the species furthest behind its share. */
function fill(ctx: SectionCtx, cands: XY[], wants: Want[], packing: number, plants: DesignPlant[], pick?: (xy: XY, open: Want[]) => Want | undefined) {
  const left = wants.map((w) => w.n);
  const placed = wants.map(() => 0);
  for (const xy of cands) {
    const open = wants.filter((_, i) => left[i] > 0);
    if (!open.length) break;
    let w = pick ? pick(xy, open) : undefined;
    if (!w) {
      // Furthest behind its target share goes next.
      let best = -1;
      let bestR = Infinity;
      for (let i = 0; i < wants.length; i++) {
        if (left[i] <= 0) continue;
        const r = placed[i] / wants[i].n;
        if (r < bestR) {
          bestR = r;
          best = i;
        }
      }
      w = wants[best];
    }
    const i = wants.indexOf(w);
    const r = w.s.canopyDiameterM / 2;
    const tree = w.s.form === "tree";
    if (blocked(ctx, xy, r)) continue;
    if (!ctx.hash.free(xy, r, packing, tree)) {
      // Try the other species that still need places; smaller crowns may fit.
      const alt = wants.filter((x, j) => left[j] > 0 && x !== w).sort((a, b) => a.s.canopyDiameterM - b.s.canopyDiameterM);
      const fit = alt.find((x) => !blocked(ctx, xy, x.s.canopyDiameterM / 2) && ctx.hash.free(xy, x.s.canopyDiameterM / 2, packing, x.s.form === "tree"));
      if (!fit) continue;
      w = fit;
    }
    const j = wants.indexOf(w);
    const rr = w.s.canopyDiameterM / 2;
    ctx.hash.add(xy, rr, w.s.form === "tree");
    plants.push({ id: `${ctx.idx}:${plants.length}`, speciesId: w.s.id, xy, r: rr, section: ctx.idx, role: w.role });
    left[j]--;
    placed[j]++;
    void i;
  }
}

/** Rows along the section's long axis at each species' planting distance, species grouped by water need. */
function rows(ctx: SectionCtx, wants: Want[], plants: DesignPlant[], triangular: boolean) {
  const { minA, maxA, minB, maxB } = localBounds(ctx.ring, ctx.f);
  const water = { very_low: 0, low: 1, medium: 2, high: 3 } as const;
  const sorted = [...wants].sort((a, b) => water[a.s.waterNeed] - water[b.s.waterNeed]);
  const left = new Map(sorted.map((w) => [w, w.n]));
  const area = new Map(sorted.map((w) => [w, 0]));
  let b = minB;
  let prevHalf = 0;
  let rowNo = 0;
  for (let guard = 0; guard < 4000; guard++) {
    const open = sorted.filter((w) => left.get(w)! > 0);
    if (!open.length) break;
    // Neighbouring species in a row alternate within the same water group (cross-pollination, one drip line).
    const w = open.reduce((best, x) => (area.get(x)! < area.get(best)! - 1e-6 ? x : best), open[0]);
    const mates = open.filter((x) => water[x.s.waterNeed] === water[w.s.waterNeed] && Math.abs(x.s.spacingM - w.s.spacingM) <= 1.5);
    const s = Math.max(0.5, Math.max(...mates.map((x) => x.s.spacingM)));
    const k = triangular ? Math.sqrt(3) / 2 : 1;
    const half = (s * k) / 2;
    const rb = b + (prevHalf === 0 ? Math.max(half, ctx.edgeClear) : prevHalf + half);
    if (rb > maxB) break;
    const off = triangular && rowNo % 2 ? s / 2 : 0;
    let n = 0;
    let m = 0;
    for (let a = minA + s / 2 + off; a < maxA; a += s) {
      const sp = mates[m % mates.length];
      if (left.get(sp)! <= 0) {
        m++;
        continue;
      }
      const xy = ctx.f.toWorld([a, rb]);
      const r = sp.s.canopyDiameterM / 2;
      if (blocked(ctx, xy, Math.min(r, s / 2))) continue;
      if (!ctx.hash.free(xy, Math.min(r, s / 2), 0.95, true)) continue;
      ctx.hash.add(xy, Math.min(r, s / 2), true);
      plants.push({ id: `${ctx.idx}:${plants.length}`, speciesId: sp.s.id, xy, r, section: ctx.idx, role: sp.role });
      left.set(sp, left.get(sp)! - 1);
      area.set(sp, area.get(sp)! + s * s * k);
      n++;
      m++;
    }
    for (const x of mates) area.set(x, area.get(x)! + (n === 0 ? 1e-3 : 0));
    b = rb;
    prevHalf = half;
    rowNo++;
  }
}

/** Points on both sides of every path, at a spacing. */
function pathEdges(ctx: SectionCtx, spacing: (side: number) => number, offset: number): XY[] {
  const out: XY[] = [];
  for (const p of ctx.fw.paths) {
    for (const side of [1, -1]) {
      const off = p.widthM / 2 + offset;
      for (const { p: at, dir } of along(p.line, spacing(side), side > 0 ? spacing(side) / 2 : spacing(side))) out.push([at[0] - dir[1] * off * side, at[1] + dir[0] * off * side]);
    }
  }
  return out;
}

function edgePoints(ctx: SectionCtx, inset: number, step: number): XY[] {
  const c = ringCentroid(ctx.ring);
  const out: XY[] = [];
  for (const { p: at, dir } of along(ctx.ring, step)) {
    // Inward normal: towards the centroid.
    let nx = -dir[1];
    let ny = dir[0];
    if ((c[0] - at[0]) * nx + (c[1] - at[1]) * ny < 0) {
      nx = -nx;
      ny = -ny;
    }
    out.push([at[0] + nx * inset, at[1] + ny * inset]);
  }
  return out;
}

const bySun = () => {
  // Sunny side first: south and west (northern hemisphere) take the shade trees.
  return (p: XY) => -(p[1] + p[0] * 0.6);
};

function placeSection(ctx: SectionCtx, spec: ConceptSpec, wants: Want[], plants: DesignPlant[]) {
  const tree = wants.filter((w) => w.s.form === "tree");
  const shrub = wants.filter((w) => w.s.form !== "tree");
  const maxR = Math.max(1, ...wants.map((w) => w.s.canopyDiameterM / 2));
  const minR = Math.max(0.4, Math.min(...wants.map((w) => w.s.canopyDiameterM / 2), 3));
  const sun = bySun();
  const c = ringCentroid(ctx.ring);
  switch (ctx.concept) {
    case "mixedOrchard": {
      rows(ctx, wants.filter((w) => w.role === "fruit" || w.s.form === "tree"), plants, false);
      fill(ctx, edgePoints(ctx, 1.5, Math.max(1.5, minR * 1.6)), shrub.filter((w) => w.role !== "fruit"), 0.9, plants);
      break;
    }
    case "productive": {
      // Fruit trees on the north side so they do not shade the beds.
      const north = poisson(ctx, Math.max(2.5, maxR * 1.4)).sort((a, b) => b[1] - a[1]);
      fill(ctx, north, tree, spec.packing, plants);
      fill(ctx, edgePoints(ctx, 1, Math.max(1.5, minR * 1.6)), shrub, 0.9, plants);
      break;
    }
    case "geometric": {
      // Allées along the paths, a clipped evergreen frame on the boundary, mirrored accents around the centre.
      const s = Math.max(4, maxR * 1.9);
      const edges = pathEdges(ctx, () => s, Math.max(1.5, maxR * 0.7));
      const frame = edgePoints(ctx, Math.max(1, ctx.edgeClear) + 0.8, Math.max(1.2, minR * 2));
      const screens = wants.filter((w) => w.role === "screen" || w.s.form !== "tree");
      const allee = wants.filter((w) => w.role === "canopy" || w.role === "accent" || w.role === "fruit");
      fill(ctx, edges, allee.length ? allee : tree, 1, plants);
      fill(ctx, frame, screens.length ? screens : shrub, 0.9, plants);
      // Remaining plants on a regular grid aligned with the plot.
      const { minA, maxA, minB, maxB } = localBounds(ctx.ring, ctx.f);
      const grid: XY[] = [];
      for (let a = minA + s / 2; a < maxA; a += s) for (let b = minB + s / 2; b < maxB; b += s) grid.push(ctx.f.toWorld([a, b]));
      grid.sort((p, q) => Math.hypot(p[0] - c[0], p[1] - c[1]) - Math.hypot(q[0] - c[0], q[1] - c[1]));
      fill(ctx, grid, wants, 1, plants);
      break;
    }
    case "modern": {
      // Bosque: single-species blocks on a strict module, plus linear planters.
      const s = Math.max(4, maxR * 1.8);
      const { minA, maxA, minB, maxB } = localBounds(ctx.ring, ctx.f);
      const grid: XY[] = [];
      for (let a = minA + s / 2; a < maxA; a += s) for (let b = minB + s / 2; b < maxB; b += s) grid.push(ctx.f.toWorld([a, b]));
      // Blocks: sort by block (strips across the long axis) so each species fills whole blocks.
      const block = (p: XY) => Math.floor((ctx.f.toLocal(p)[0] - minA) / (s * 3));
      grid.sort((p, q) => block(p) - block(q) || sun(p) - sun(q));
      let cur = 0;
      const order = [...tree].sort((a, b) => b.s.canopyDiameterM - a.s.canopyDiameterM);
      const placedOf = (w: Want) => plants.filter((p) => p.speciesId === w.s.id && p.section === ctx.idx).length;
      fill(ctx, grid, order, 1, plants, (_xy, open) => {
        while (cur < order.length && (placedOf(order[cur]) >= order[cur].n || !open.includes(order[cur]))) cur++;
        return order[cur];
      });
      fill(ctx, pathEdges(ctx, () => Math.max(1.2, minR * 2), 1), shrub, 0.95, plants);
      break;
    }
    case "walking": {
      const s = Math.max(5, maxR * 2);
      fill(ctx, pathEdges(ctx, () => s, Math.max(1.5, maxR * 0.6)), tree.length ? tree : wants, ctx.concept === "walking" ? 0.95 : 1, plants);
      fill(ctx, poisson(ctx, Math.max(2, minR * 1.6)).sort((a, b) => sun(a) - sun(b)), wants, spec.packing, plants);
      break;
    }
    case "shade": {
      // Biggest crowns on the south and west and around seating and open space.
      const pts = poisson(ctx, Math.max(2.5, maxR * 1.2));
      const near = (p: XY) =>
        Math.min(
          ...ctx.fw.open.map((o) => distToLine(p, o)),
          ...ctx.fw.paths.map((x) => distToLine(p, x.line)),
          60,
        );
      const key = new Map(pts.map((p) => [p, sun(p) * 0.3 + near(p)]));
      pts.sort((a, b) => key.get(a)! - key.get(b)!);
      fill(ctx, pts, [...tree].sort((a, b) => b.s.canopyDiameterM - a.s.canopyDiameterM), spec.packing, plants);
      fill(ctx, poisson(ctx, Math.max(1.5, minR * 1.5)), shrub, 0.9, plants);
      break;
    }
    case "decorative": {
      // Focal flowering trees in symmetric pairs around the centre, shrub borders along paths.
      const accents = wants.filter((w) => w.role === "accent" || w.role === "fruit");
      const ringPts: XY[] = [];
      const { minA, maxA, minB, maxB } = localBounds(ctx.ring, ctx.f);
      const lc = ctx.f.toLocal(c);
      for (const k of [0.42, 0.62, 0.82])
        for (let i = 0; i < 8; i++) {
          const ang = (i / 8) * Math.PI * 2;
          ringPts.push(ctx.f.toWorld([lc[0] + Math.cos(ang) * (maxA - minA) * k * 0.5, lc[1] + Math.sin(ang) * (maxB - minB) * k * 0.5]));
        }
      fill(ctx, ringPts, accents.length ? accents : tree, 1, plants);
      fill(ctx, pathEdges(ctx, () => Math.max(1.2, minR * 1.8), 0.8), shrub, 0.9, plants);
      fill(ctx, poisson(ctx, Math.max(2, maxR)).sort((a, b) => sun(a) - sun(b)), wants, spec.packing, plants);
      break;
    }
    case "biodiversity": {
      // Thickets: clusters mixing canopy, small trees and shrubs, plus a hedgerow on the boundary.
      fill(ctx, edgePoints(ctx, 1.2, Math.max(1.2, minR * 1.5)), shrub, 0.8, plants);
      const seeds = poisson(ctx, Math.max(10, maxR * 4));
      const pts = poisson(ctx, Math.max(1.5, minR * 1.3));
      const dist = new Map<XY, number>();
      for (const p of pts) {
        let d = 1e6;
        for (const q of seeds) d = Math.min(d, Math.hypot(q[0] - p[0], q[1] - p[1]));
        dist.set(p, d);
      }
      pts.sort((a, b) => dist.get(a)! - dist.get(b)!);
      fill(ctx, pts, wants, spec.packing, plants);
      break;
    }
    default: {
      // Natural: species in drifts of 3–7, larger trees on the sunny side.
      const pts = poisson(ctx, Math.max(2, minR * 1.5)).sort((a, b) => sun(a) - sun(b));
      const drifts = poisson(ctx, Math.max(8, maxR * 3.5));
      const owner = new Map<string, Want>();
      drifts.forEach((d, i) => owner.set(`${Math.round(d[0])},${Math.round(d[1])}`, wants[i % Math.max(1, wants.length)]));
      fill(ctx, pts, tree, spec.packing, plants, (xy, open) => {
        let best: XY | null = null;
        let bd = Infinity;
        for (const d of drifts) {
          const dd = Math.hypot(d[0] - xy[0], d[1] - xy[1]);
          if (dd < bd) {
            bd = dd;
            best = d;
          }
        }
        const w = best ? owner.get(`${Math.round(best[0])},${Math.round(best[1])}`) : undefined;
        return w && open.includes(w) ? w : undefined;
      });
      fill(ctx, poisson(ctx, Math.max(1.2, minR * 1.3)).sort((a, b) => sun(a) - sun(b)), shrub, 0.9, plants);
    }
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Beds (groundcovers and crops)

function placeBeds(ctx: SectionCtx, spec: ConceptSpec, beds: { s: Species; m2: number }[], elements: DesignElement[]) {
  if (!beds.length) return;
  const sectionArea = ringArea(ctx.ring);
  const fwBeds = ctx.fw.beds.filter((b) => ringArea(b) > 0.5);
  if (fwBeds.length) {
    // Productive: assign whole beds to crops in turn until each has its area.
    let i = 0;
    const left = beds.map((b) => b.m2);
    for (const poly of fwBeds) {
      const open = beds.filter((_, j) => left[j] > 0);
      if (!open.length) break;
      const b = open[i++ % open.length];
      const j = beds.indexOf(b);
      left[j] -= ringArea(poly);
      elements.push({ kind: "bed", section: ctx.idx, poly, speciesId: b.s.id });
    }
    return;
  }
  // Others: organic or rectangular beds near paths and the open space.
  const { minA, maxA, minB, maxB } = localBounds(ctx.ring, ctx.f);
  const rand = ctx.rand;
  for (const b of beds) {
    let left = Math.min(b.m2, sectionArea * Math.max(0.05, spec.beds));
    for (let tries = 0; tries < 40 && left > 1; tries++) {
      const size = Math.min(left, Math.max(6, sectionArea * 0.02));
      const ra = Math.sqrt(size / Math.PI) * 1.4;
      const rb = (size / Math.PI) / ra;
      const ca = minA + ra + rand() * Math.max(0, maxA - minA - 2 * ra);
      const cb = minB + rb + rand() * Math.max(0, maxB - minB - 2 * rb);
      const poly = ctx.concept === "modern" || ctx.concept === "geometric" ? rectLocal(ctx.f, ca - ra, ca + ra, cb - rb * 0.6, cb + rb * 0.6) : ellipseLocal(ctx.f, ca, cb, ra, rb, 18);
      const centre = ctx.f.toWorld([ca, cb]);
      if (poly.some((p) => !pointInRing(p, ctx.ring)) || blocked(ctx, centre, Math.max(ra, rb)) || !ctx.hash.free(centre, Math.max(ra, rb) * 0.8, 1, false)) continue;
      elements.push({ kind: "bed", section: ctx.idx, poly, speciesId: b.s.id });
      ctx.hash.add(centre, Math.max(ra, rb) * 0.8, false);
      left -= ringArea(poly);
    }
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Counts

function sectionWants(
  plantable: number,
  spec: ConceptSpec,
  mix: { s: Species; role: Role; count: number | null; fit: number }[],
  explicit: Map<string, number>,
  purposeCover: number,
): Want[] {
  const accepted = mix.filter((m) => woody(m.role) && (spec.roles[m.role] ?? 0) > 0);
  const auto = accepted.filter((m) => m.count == null);
  const out: Want[] = [];
  for (const m of accepted) if (m.count != null) out.push({ s: m.s, role: m.role, n: explicit.get(m.s.id) ?? 0 });
  const coverTarget = Math.min(0.75, (spec.cover + purposeCover) / 2) * plantable;
  const given = out.reduce((s, w) => s + w.n * canopyArea(w.s), 0);
  const free = Math.max(0, coverTarget - given);
  const weights = auto.map((m) => (spec.roles[m.role] ?? 0) * (0.5 + m.fit));
  const total = weights.reduce((a, b) => a + b, 0) || 1;
  auto.forEach((m, i) => {
    const areaFor = (free * weights[i]) / total;
    const n = Math.max(1, Math.round(areaFor / canopyArea(m.s)));
    out.push({ s: m.s, role: m.role, n: m.s.form === "tree" ? n : Math.round(n * 1.6) });
  });
  return out.filter((w) => w.n > 0);
}

// ---------------------------------------------------------------------------------------------------------------

export function generateDesign(input: DesignInput): Design {
  const t0 = typeof performance !== "undefined" ? performance.now() : Date.now();
  const { site, purpose, species } = input;
  const ring = plotRing(site);
  const rings = splitRing(ring, input.split);
  const totalArea = rings.reduce((s, r) => s + ringArea(r), 0) || 1;
  const mix = input.mix
    .map((m) => {
      const s = species.get(m.speciesId);
      return s ? { s, role: roleOf(s), count: m.count, fit: purposeFit(s, purpose) } : null;
    })
    .filter((x): x is NonNullable<typeof x> => Boolean(x));
  const plants: DesignPlant[] = [];
  const elements: DesignElement[] = [];
  const sections: SectionPlan[] = [];
  const cellSize = Math.max(2, Math.max(...mix.map((m) => m.s.canopyDiameterM), 4));
  const hash = new DiscHash(cellSize);
  for (const o of input.obstacles ?? []) hash.add(o.xy, o.r, true);
  const plotCentre = ringCentroid(ring);

  const bedMix = mix.filter((m) => !woody(m.role));
  const productiveIdx = rings.findIndex((_, i) => (input.concepts[i] ?? input.concepts[0]) === "productive");

  rings.forEach((r, idx) => {
    const concept = input.concepts[idx] ?? input.concepts[0] ?? "natural";
    const spec = CONCEPT_SPECS[concept];
    const f = frameOf(ring);
    const areaS = ringArea(r);
    const isMain = pointInRing(plotCentre, r) || rings.length === 1;
    const fw = framework(r, f, idx, concept, purpose, isMain);
    const ctx: SectionCtx = {
      idx,
      ring: r,
      f,
      fw,
      hash,
      edgeClear: purpose.profile.edgeClearM,
      rand: mulberry((input.seed ?? 7) * 131 + idx * 17 + concept.length),
      purpose,
      concept,
    };
    sections.push({ index: idx, ring: r, areaM2: Math.round(areaS), concept });
    elements.push(...fw.elements);
    const openArea = fw.open.reduce((s, o) => s + ringArea(o), 0);
    const pathArea = fw.paths.reduce((s, p) => s + polylineLength(p.line) * p.widthM, 0);
    const plantable = Math.max(0, areaS - openArea - pathArea);
    const share = areaS / totalArea;
    // Explicit counts: this section's share of what is still unplaced among the sections that accept the species.
    const explicit = new Map<string, number>();
    for (const m of mix) {
      if (m.count == null || !woody(m.role)) continue;
      const accepting = rings.map((rr, j) => ({ j, a: ringArea(rr), c: input.concepts[j] ?? input.concepts[0] ?? "natural" })).filter(
        (x) => x.j >= idx && (CONCEPT_SPECS[x.c].roles[m.role] ?? 0) > 0,
      );
      if (!accepting.some((x) => x.j === idx)) continue;
      const placedSoFar = plants.filter((p) => p.speciesId === m.s.id).length;
      const remaining = Math.max(0, m.count - placedSoFar);
      const sumA = accepting.reduce((t, x) => t + x.a, 0) || 1;
      explicit.set(m.s.id, accepting.length === 1 ? remaining : Math.round((remaining * areaS) / sumA));
    }
    const wants = sectionWants(plantable, spec, mix, explicit, purpose.profile.cover);
    const before = plants.length;
    placeSection(ctx, spec, wants, plants);
    // Small plots leave the concept's pattern little room (a park loop on 400 m² can crowd out every tree): any
    // plants still missing go to the free space that is left, so the layout always carries its planting.
    if (ctx.concept !== "productive" && ctx.concept !== "mixedOrchard") {
      const placed = new Map<string, number>();
      for (const p of plants.slice(before)) placed.set(p.speciesId, (placed.get(p.speciesId) ?? 0) + 1);
      const rest = wants.map((w) => ({ ...w, n: Math.max(0, w.n - (placed.get(w.s.id) ?? 0)) })).filter((w) => w.n > 0);
      if (rest.length) {
        const minR = Math.max(0.4, Math.min(...rest.map((w) => w.s.canopyDiameterM / 2), 3));
        fill(ctx, poisson(ctx, Math.max(1, minR * 1.3)), rest, spec.packing, plants);
      }
    }

    // Beds: crops go to productive sections (or the first section if none); groundcovers anywhere.
    const beds = bedMix
      .filter((m) => m.role === "ground" || productiveIdx < 0 ? idx === 0 || m.role === "ground" : idx === productiveIdx)
      .map((m) => {
        const defaultM2 = (m.role === "bed" ? Math.max(spec.beds, 0.1) : Math.max(spec.beds, 0.04)) * areaS / Math.max(1, bedMix.length);
        const m2 = m.count != null ? (m.role === "ground" ? m.count * share : m.count) : defaultM2;
        return { s: m.s, m2 };
      });
    placeBeds(ctx, spec, beds, elements);
  });

  // Fit automatic counts to the water: thin plants of automatic species evenly until the demand fits.
  let waterScale = 1;
  let overWater = false;
  const autoIds = new Set(mix.filter((m) => m.count == null).map((m) => m.s.id));
  const demandOf = (list: DesignPlant[], beds: DesignElement[]) => {
    const out = Array(12).fill(0) as number[];
    const per = new Map<string, number[]>();
    const get = (s: Species) => per.get(s.id) ?? (per.set(s.id, plantMonthlyM3(s, site)), per.get(s.id)!);
    for (const p of list) {
      const s = species.get(p.speciesId)!;
      const m = get(s);
      for (let i = 0; i < 12; i++) out[i] += m[i];
    }
    for (const b of beds) {
      const s = species.get(b.speciesId!)!;
      const m = get(s);
      const n = ringArea(b.poly!) / plantArea(s);
      for (let i = 0; i < 12; i++) out[i] += m[i] * n;
    }
    return out;
  };
  let finalPlants = plants;
  let bedEls = elements.filter((e) => e.kind === "bed");
  if (waterKnown(site) && !(site.answers.water?.rainOnly && !site.answers.water.sources.length)) {
    const k = maxMultiple(demandOf(finalPlants, bedEls), site, 1e6);
    if (k < 1) {
      const fixed = demandOf(finalPlants.filter((p) => !autoIds.has(p.speciesId)), bedEls.filter((b) => !autoIds.has(b.speciesId!)));
      const kFixed = maxMultiple(fixed, site, 1e6);
      if (kFixed < 1) overWater = true;
      const autos = finalPlants.filter((p) => autoIds.has(p.speciesId));
      // Binary search on the share of automatic plants kept.
      let lo = 0;
      let hi = 1;
      // Orchard rows are thinned by planting fewer whole rows (the first rows are kept, the rest stays open for
      // later); other layouts keep an even share of plants everywhere.
      const rowConcept = (p: DesignPlant) => {
        const c = input.concepts[p.section] ?? input.concepts[0];
        return c === "mixedOrchard" || c === "productive";
      };
      const keep = (share: number) => {
        const step = share > 0 ? 1 / share : Infinity;
        const kept = new Set<string>();
        let acc = 0;
        const rowTotal = new Map<number, number>();
        for (const p of autos) if (rowConcept(p)) rowTotal.set(p.section, (rowTotal.get(p.section) ?? 0) + 1);
        const rowSeen = new Map<number, number>();
        for (const p of autos) {
          if (rowConcept(p)) {
            const seen = (rowSeen.get(p.section) ?? 0) + 1;
            rowSeen.set(p.section, seen);
            if (seen <= Math.round(share * rowTotal.get(p.section)!)) kept.add(p.id);
            continue;
          }
          acc += 1;
          if (acc >= step) {
            acc -= step;
            kept.add(p.id);
          }
        }
        return kept;
      };
      const autoBeds = bedEls.filter((b) => autoIds.has(b.speciesId!));
      for (let i = 0; i < 14; i++) {
        const mid = (lo + hi) / 2;
        const kept = keep(mid);
        const list = finalPlants.filter((p) => !autoIds.has(p.speciesId) || kept.has(p.id));
        const fixedBeds = bedEls.filter((b) => !autoIds.has(b.speciesId!));
        const bedsScaled = autoBeds.slice(0, Math.round(autoBeds.length * mid));
        if (maxMultiple(demandOf(list, [...fixedBeds, ...bedsScaled]), site, 2) >= 1) lo = mid;
        else hi = mid;
      }
      waterScale = Math.round(lo * 100) / 100;
      const kept = keep(lo);
      finalPlants = finalPlants.filter((p) => !autoIds.has(p.speciesId) || kept.has(p.id));
      const keepBeds = new Set(autoBeds.slice(0, Math.round(autoBeds.length * lo)));
      const dropped = new Set(autoBeds.filter((b) => !keepBeds.has(b)));
      for (let i = elements.length - 1; i >= 0; i--) if (dropped.has(elements[i])) elements.splice(i, 1);
      bedEls = elements.filter((e) => e.kind === "bed");
    }
  }

  // Hand edits.
  const byId = new Map(finalPlants.map((p) => [p.id, p]));
  for (const e of input.edits ?? []) {
    if (e.op === "add") {
      const s = species.get(e.speciesId);
      if (!s) continue;
      const sec = Math.max(0, sections.findIndex((x) => pointInRing(e.xy, x.ring)));
      byId.set(e.id, { id: e.id, speciesId: s.id, xy: e.xy, r: s.canopyDiameterM / 2, section: sec, role: roleOf(s), manual: true });
    } else if (e.op === "remove") byId.delete(e.id);
    else if (e.op === "move") {
      const p = byId.get(e.id);
      if (p) byId.set(e.id, { ...p, xy: e.xy, manual: true });
    } else if (e.op === "replace") {
      const p = byId.get(e.id);
      const s = species.get(e.speciesId);
      if (p && s) byId.set(e.id, { ...p, speciesId: s.id, r: s.canopyDiameterM / 2, role: roleOf(s), manual: true });
    }
  }
  finalPlants = [...byId.values()];

  const counts: Record<string, number> = {};
  for (const p of finalPlants) counts[p.speciesId] = (counts[p.speciesId] ?? 0) + 1;
  const bedsM2: Record<string, number> = {};
  for (const b of bedEls) bedsM2[b.speciesId!] = Math.round((bedsM2[b.speciesId!] ?? 0) + ringArea(b.poly!));
  const covered = finalPlants.reduce((s, p) => s + Math.PI * p.r * p.r, 0);
  const monthlyM3 = demandOf(finalPlants, bedEls).map((v) => Math.round(v * 10) / 10);
  if (waterKnown(site) && maxMultiple(monthlyM3, site, 2) < 1 && waterScale === 1) overWater = true;
  const t1 = typeof performance !== "undefined" ? performance.now() : Date.now();
  return {
    sections,
    plants: finalPlants,
    elements,
    counts,
    bedsM2,
    coverPct: site.areaM2 ? Math.min(100, Math.round((covered / site.areaM2) * 100)) : 0,
    monthlyM3,
    waterScale,
    overWater,
    ms: Math.round(t1 - t0),
  };
}

/** Converts plan coordinates back to longitude/latitude. */
export function toLonLat(site: SiteAssessment) {
  return makeProjection(site.centroid).toLonLat;
}

/** Species that fit a purpose (no conflicting traits), best first; used to build the starting mix. */
export function startingMix(suitable: Species[], purpose: Purpose, max = 7): MixItem[] {
  const ok = suitable.filter((s) => !conflicts(s, purpose).length && s.form !== "crop");
  const ranked = [...ok].sort((a, b) => purposeFit(b, purpose) - purposeFit(a, purpose));
  const out: Species[] = [];
  const roleCount = new Map<Role, number>();
  const caps: Partial<Record<Role, number>> = purpose.caps;
  for (const s of ranked) {
    const r = roleOf(s);
    if ((roleCount.get(r) ?? 0) >= (caps[r as keyof typeof caps] ?? 0)) continue;
    roleCount.set(r, (roleCount.get(r) ?? 0) + 1);
    out.push(s);
    if (out.length >= max) break;
  }
  // Productive purposes start with vegetables or field crops.
  // A purpose with nothing suitable in its roles (say, an orchard where no fruit tree fits the climate) still starts
  // with the best plants that do fit.
  if (!out.length) out.push(...ranked.filter((s) => s.form === "tree").slice(0, 3));
  if (purpose.crops) out.push(...suitable.filter((s) => s.form === "crop").slice(0, purpose.crops));
  return out.map((s) => ({ speciesId: s.id, count: null }));
}

/** The design as a classic blueprint (longitude/latitude placements, counts, watering) for forecasts and saving. */
export function designToBlueprint(design: Design, site: SiteAssessment, species: Map<string, Species>): Blueprint {
  const ll = makeProjection(site.centroid).toLonLat;
  const placements: PlantPlacement[] = design.plants.map((p) => ({ id: p.id, speciesId: p.speciesId, position: ll(p.xy), canopyRadiusM: p.r }));
  const counts: Record<string, number> = { ...design.counts };
  for (const [id, m2] of Object.entries(design.bedsM2)) {
    const s = species.get(id);
    if (s) counts[id] = Math.max(1, Math.round(m2 / plantArea(s)));
  }
  const used = Object.keys(counts).map((id) => species.get(id)).filter((s): s is Species => Boolean(s));
  const watering = wateringSchedule(site.climate, used);
  const annualLitres = watering.reduce((sum, m) => sum + used.reduce((s, sp) => s + (m.litresPerPlant[sp.id] ?? 0) * (counts[sp.id] ?? 0), 0), 0);
  const lawnAnnualLitres = Math.round(
    site.climate.reduce((s, m) => s + Math.max(0, m.et0Mm * LAWN_KC - EFFECTIVE_RAIN * m.precipitationMm) * site.areaM2, 0),
  );
  const covered = design.plants.reduce((s, p) => s + Math.PI * p.r * p.r, 0);
  return {
    placements,
    counts,
    canopyCoverPct: site.areaM2 ? Math.min(100, Math.round((covered / site.areaM2) * 100)) : 0,
    watering,
    annualLitres,
    lawnAnnualLitres,
    bedsM2: design.bedsM2,
    features: {
      paths: design.elements.filter((e) => e.kind === "path").map((e) => ({ line: e.line!.map(ll), widthM: e.widthM! })),
      open: design.elements.filter((e) => e.poly && e.kind !== "bed").map((e) => e.poly!.map(ll)),
    },
  };
}
