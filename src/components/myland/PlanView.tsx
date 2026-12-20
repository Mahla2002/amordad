"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Design, DesignElement, DesignPlant, XY } from "@/lib/design";
import { NURSERY_AGE, sizeAt } from "@/lib/forecast";
import type { MonthlyClimate, Species } from "@/lib/types";
import { adjust, crownShape, hashOf, lookOf, seeded } from "./plantLook";

export type Tool = "select" | "add" | "remove";

interface Props {
  design: Design;
  ring: XY[];
  species: Map<string, Species>;
  existing: { id: string; xy: XY; r: number }[];
  month: number;
  year: number;
  climate: MonthlyClimate[];
  tool: Tool;
  selectedId: string | null;
  activeSection: number | null;
  onSelect: (id: string | null) => void;
  onAdd: (xy: XY) => void;
  onRemove: (id: string) => void;
  onMove: (id: string, xy: XY) => void;
  onSection: (index: number) => void;
  labels: { north: string; sections: string[] };
}

/** Unit crown outlines: lobed circles, star-like conifers and palm fronds, a few variants per shape. */
function crownPath(shape: string, variant: number): string {
  const r = seeded(variant * 7919 + shape.length * 31);
  if (shape === "palm") {
    let d = "";
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + r() * 0.3;
      const ex = Math.cos(a);
      const ey = Math.sin(a);
      const px = -ey * 0.16;
      const py = ex * 0.16;
      d += `M0 0 Q${(ex * 0.5 + px).toFixed(3)} ${(ey * 0.5 + py).toFixed(3)} ${ex.toFixed(3)} ${ey.toFixed(3)} Q${(ex * 0.5 - px).toFixed(3)} ${(ey * 0.5 - py).toFixed(3)} 0 0Z`;
    }
    return d;
  }
  const conifer = shape === "conical" || shape === "columnar";
  const lobes = conifer ? 16 : shape === "shrub" ? 7 : shape === "spreading" || shape === "umbrella" ? 9 : 8;
  const depth = conifer ? 0.22 : shape === "shrub" ? 0.12 : 0.1;
  const pts: [number, number][] = [];
  const n = lobes * 4;
  const phase = r() * Math.PI * 2;
  const amps = Array.from({ length: lobes }, () => 0.85 + r() * 0.3);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + phase;
    const lobe = Math.floor(i / 4);
    const t = (i % 4) / 4;
    const bump = conifer ? (i % 2 ? 1 - depth : 1) : 1 - depth + depth * Math.sin(t * Math.PI) * amps[lobe];
    pts.push([Math.cos(a) * bump, Math.sin(a) * bump]);
  }
  if (conifer) return `M${pts.map((p) => `${p[0].toFixed(3)} ${p[1].toFixed(3)}`).join("L")}Z`;
  // Smooth with quadratic curves through midpoints.
  let d = "";
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    d += i === 0 ? `M${m[0].toFixed(3)} ${m[1].toFixed(3)}` : `Q${a[0].toFixed(3)} ${a[1].toFixed(3)} ${m[0].toFixed(3)} ${m[1].toFixed(3)}`;
  }
  return `${d}Z`;
}

const polyD = (pts: XY[]) => `M${pts.map((p) => `${p[0].toFixed(2)} ${p[1].toFixed(2)}`).join("L")}Z`;
const lineD = (pts: XY[]) => `M${pts.map((p) => `${p[0].toFixed(2)} ${p[1].toFixed(2)}`).join("L")}`;

const GROUND = {
  plot: "#dfe3c4",
  lawn: "#b9d08f",
  plaza: "#e8dfcc",
  play: "#efc79c",
  sport: "#9fc47f",
  path: "#ece2cc",
  pathEdge: "#c9b991",
  soil: "#a98458",
};

const SECTION_LETTERS = ["A", "B", "C", "D"];

export default function PlanView(props: Props) {
  const { design, ring, species, month, year, climate, tool, selectedId } = props;
  const svgRef = useRef<SVGSVGElement>(null);
  const bounds = useMemo(() => {
    const xs = ring.map((p) => p[0]);
    const ys = ring.map((p) => p[1]);
    const pad = Math.max(4, (Math.max(...xs) - Math.min(...xs)) * 0.04);
    return { x: Math.min(...xs) - pad, y: Math.min(...ys) - pad, w: Math.max(...xs) - Math.min(...xs) + 2 * pad, h: Math.max(...ys) - Math.min(...ys) + 2 * pad };
  }, [ring]);
  // The zoomed/panned view belongs to one plot outline; a new outline starts from its own bounds.
  const [viewFor, setViewFor] = useState({ bounds, view: bounds });
  const view = viewFor.bounds === bounds ? viewFor.view : bounds;
  const setView = useCallback(
    (fn: (v: typeof bounds) => typeof bounds) => setViewFor((cur) => ({ bounds, view: fn(cur.bounds === bounds ? cur.view : bounds) })),
    [bounds],
  );
  const [drag, setDrag] = useState<{ id: string; xy: XY } | null>(null);
  const pan = useRef<{ x: number; y: number; vx: number; vy: number } | null>(null);

  const toPlan = useCallback((clientX: number, clientY: number): XY => {
    const svg = svgRef.current!;
    const pt = svg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    const p = pt.matrixTransform(svg.getScreenCTM()!.inverse());
    return [p.x, -p.y];
  }, []);

  // Crown size at the chosen year, per species.
  const sizeFor = useMemo(() => {
    const m = new Map<string, number>();
    for (const p of design.plants) if (!m.has(p.speciesId)) {
      const s = species.get(p.speciesId)!;
      m.set(p.speciesId, Math.max(0.35, sizeAt(s, NURSERY_AGE + year).canopyM / 2));
    }
    return m;
  }, [design.plants, species, year]);

  const looks = useMemo(() => {
    const m = new Map<string, ReturnType<typeof lookOf>>();
    for (const id of new Set(design.plants.map((p) => p.speciesId))) m.set(id, lookOf(species.get(id)!, month, climate, NURSERY_AGE + year));
    return m;
  }, [design.plants, species, month, climate, year]);

  const shapes = useMemo(() => {
    const m = new Map<string, string>();
    const get = (shape: string, v: number) => {
      const k = `${shape}-${v}`;
      if (!m.has(k)) m.set(k, crownPath(shape, v));
      return k;
    };
    return { get, paths: m };
  }, []);

  const plants = useMemo(() => {
    const list = design.plants.map((p) => (drag && drag.id === p.id ? { ...p, xy: drag.xy } : p));
    // Shrubs first, then trees from small to large, so big crowns sit on top as in an aerial view.
    return list
      .map((p) => {
        const s = species.get(p.speciesId)!;
        return { p, s, r: sizeFor.get(p.speciesId) ?? p.r, shape: crownShape(s), v: hashOf(p.id) % 4 };
      })
      .sort((a, b) => (a.s.form === "tree" ? 1 : 0) - (b.s.form === "tree" ? 1 : 0) || a.r - b.r);
  }, [design.plants, drag, species, sizeFor]);

  const usedShapes = new Set(plants.map((x) => shapes.get(x.shape, x.v)));
  const gradientIds = new Map<string, string>();
  for (const [id, look] of looks) if (look.foliage) gradientIds.set(id, `g-${id}`);

  function onPointerDown(e: React.PointerEvent<SVGSVGElement>) {
    const target = (e.target as Element).closest("[data-plant]") as SVGElement | null;
    const id = target?.dataset.plant ?? null;
    const xy = toPlan(e.clientX, e.clientY);
    if (tool === "add") {
      props.onAdd(xy);
      return;
    }
    if (tool === "remove") {
      if (id) props.onRemove(id);
      return;
    }
    if (id) {
      props.onSelect(id);
      (e.currentTarget as Element).setPointerCapture(e.pointerId);
      setDrag({ id, xy: design.plants.find((p) => p.id === id)!.xy });
      return;
    }
    const sec = (e.target as Element).closest("[data-section]") as SVGElement | null;
    if (sec?.dataset.section) props.onSection(Number(sec.dataset.section));
    props.onSelect(null);
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    pan.current = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y };
  }
  function onPointerMove(e: React.PointerEvent<SVGSVGElement>) {
    if (drag) {
      setDrag({ id: drag.id, xy: toPlan(e.clientX, e.clientY) });
      return;
    }
    if (pan.current) {
      const svg = svgRef.current!;
      const k = view.w / svg.clientWidth;
      setView((v) => ({ ...v, x: pan.current!.vx - (e.clientX - pan.current!.x) * k, y: pan.current!.vy - (e.clientY - pan.current!.y) * k }));
    }
  }
  function onPointerUp() {
    if (drag) {
      const p = design.plants.find((x) => x.id === drag.id);
      if (p && Math.hypot(p.xy[0] - drag.xy[0], p.xy[1] - drag.xy[1]) > 0.3) props.onMove(drag.id, drag.xy);
      setDrag(null);
    }
    pan.current = null;
  }
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const k = Math.exp(e.deltaY * 0.0015);
      const pt = svg.createSVGPoint();
      pt.x = e.clientX;
      pt.y = e.clientY;
      const p = pt.matrixTransform(svg.getScreenCTM()!.inverse());
      setView((v) => {
        const w = Math.min(bounds.w * 3, Math.max(8, v.w * k));
        const h = (w / v.w) * v.h;
        return { x: p.x - ((p.x - v.x) * w) / v.w, y: p.y - ((p.y - v.y) * h) / v.h, w, h };
      });
    };
    svg.addEventListener("wheel", wheel, { passive: false });
    return () => svg.removeEventListener("wheel", wheel);
  }, [bounds, setView]);

  const scaleM = niceScale(view.w / 5);
  const vb = `${view.x} ${-(view.y + view.h)} ${view.w} ${view.h}`;
  const stroke = view.w / 600;

  return (
    <div className="relative h-full w-full select-none overflow-hidden rounded-2xl bg-[#f4efe2]">
      <svg
        ref={svgRef}
        viewBox={vb}
        preserveAspectRatio="xMidYMid meet"
        className={`h-full w-full touch-none ${tool === "add" ? "cursor-copy" : tool === "remove" ? "cursor-not-allowed" : drag ? "cursor-grabbing" : "cursor-grab"}`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerLeave={onPointerUp}
        role="img"
      >
        <defs>
          <clipPath id="plot-clip">
            <path d={polyD(ring)} />
          </clipPath>
          <pattern id="lawn" width="1.2" height="1.2" patternUnits="userSpaceOnUse">
            <rect width="1.2" height="1.2" fill={GROUND.lawn} />
            <circle cx="0.3" cy="0.4" r="0.07" fill="#a6c27c" />
            <circle cx="0.9" cy="0.95" r="0.06" fill="#c8dca2" />
          </pattern>
          <pattern id="plot" width="2" height="2" patternUnits="userSpaceOnUse">
            <rect width="2" height="2" fill={GROUND.plot} />
            <circle cx="0.5" cy="0.6" r="0.08" fill="#d2d7b3" />
            <circle cx="1.5" cy="1.4" r="0.07" fill="#e8ebd2" />
          </pattern>
          <pattern id="plaza" width="1.5" height="1.5" patternUnits="userSpaceOnUse">
            <rect width="1.5" height="1.5" fill={GROUND.plaza} />
            <path d="M0 0H1.5M0 0V1.5" stroke="#d6cbb2" strokeWidth="0.06" />
          </pattern>
          <pattern id="play" width="1" height="1" patternUnits="userSpaceOnUse">
            <rect width="1" height="1" fill={GROUND.play} />
            <circle cx="0.5" cy="0.5" r="0.08" fill="#e7b47f" />
          </pattern>
          <pattern id="gravel" width="0.8" height="0.8" patternUnits="userSpaceOnUse">
            <rect width="0.8" height="0.8" fill={GROUND.path} />
            <circle cx="0.2" cy="0.3" r="0.05" fill="#ddd0b2" />
            <circle cx="0.6" cy="0.65" r="0.04" fill="#d6c7a4" />
          </pattern>
          <pattern id="rows" width="0.6" height="0.6" patternUnits="userSpaceOnUse" patternTransform="rotate(0)">
            <rect width="0.6" height="0.6" fill={GROUND.soil} />
            <rect width="0.6" height="0.28" fill="#8f6c45" />
          </pattern>
          {[...looks].map(([id, look]) =>
            look.foliage ? (
              <radialGradient key={id} id={`g-${id}`} cx="38%" cy="35%" r="70%">
                <stop offset="0%" stopColor={adjust(look.foliage, 0, 0.12)} />
                <stop offset="65%" stopColor={look.foliage} />
                <stop offset="100%" stopColor={adjust(look.foliage, 0, -0.1)} />
              </radialGradient>
            ) : null,
          )}
          {[...shapes.paths].filter(([k]) => usedShapes.has(k)).map(([k, d]) => (
            <path key={k} id={`c-${k}`} d={d} />
          ))}
        </defs>

        <g transform="scale(1,-1)">
          {/* Plot and sections */}
          <path d={polyD(ring)} fill="url(#plot)" stroke="#2c3b2e" strokeWidth={stroke * 2.4} />
          {design.sections.length > 1 &&
            design.sections.map((s) => (
              <path
                key={s.index}
                data-section={s.index}
                d={polyD(s.ring)}
                fill={props.activeSection === s.index ? "rgba(193,101,63,0.07)" : "transparent"}
                stroke={props.activeSection === s.index ? "#c1653f" : "#6b7a62"}
                strokeWidth={stroke * (props.activeSection === s.index ? 2 : 1)}
                strokeDasharray={`${stroke * 6} ${stroke * 4}`}
              />
            ))}

          {/* Ground elements */}
          {/* Clipped to the plot so paths that run to the boundary stop at it. */}
          <g clipPath="url(#plot-clip)">
            {design.elements.map((e, i) => (
              <Ground key={i} e={e} stroke={stroke} species={species} month={month} />
            ))}
          </g>

          {/* Shadows to the north (sun from the south). */}
          <g fill="rgba(42,52,32,0.2)">
            {plants.map(({ p, r, shape, v }) => (
              <use key={p.id} href={`#c-${shape}-${v}`} transform={`translate(${p.xy[0] + r * 0.18} ${p.xy[1] + r * 0.42}) scale(${r})`} />
            ))}
          </g>

          {/* Existing trees */}
          {props.existing.map((e) => (
            <g key={e.id}>
              <circle cx={e.xy[0]} cy={e.xy[1]} r={e.r} fill="#6f8f5a" stroke="#c1653f" strokeWidth={stroke * 2} strokeDasharray={`${stroke * 4} ${stroke * 3}`} />
            </g>
          ))}

          {/* Crowns */}
          {plants.map(({ p, s, r, shape, v }) => {
            const look = looks.get(p.speciesId)!;
            const sel = p.id === selectedId;
            const t = `translate(${p.xy[0]} ${p.xy[1]})`;
            return (
              <g key={p.id} data-plant={p.id} transform={t} className="cursor-pointer">
                {look.foliage ? (
                  <use
                    href={`#c-${shape}-${v}`}
                    transform={`scale(${r}) rotate(${(hashOf(p.id) % 360)})`}
                    fill={`url(#g-${p.speciesId})`}
                    fillOpacity={0.55 + 0.45 * look.density}
                    stroke={adjust(look.foliage, 0, -0.18)}
                    strokeWidth={stroke / Math.max(r, 0.3)}
                  />
                ) : (
                  <Bare r={r} id={p.id} stroke={stroke} />
                )}
                {look.blossom && <Dots r={r} id={`${p.id}b`} n={Math.round(8 + r * 6)} size={Math.max(0.12, r * 0.09)} color={look.blossom} />}
                {look.fruit && s.form !== "groundcover" && <Dots r={r * 0.85} id={`${p.id}f`} n={Math.round(5 + r * 3)} size={Math.max(0.12, r * 0.08)} color={look.fruit} />}
                {s.form === "tree" && look.foliage && <circle r={Math.max(0.08, r * 0.05)} fill="rgba(60,40,20,0.45)" />}
                {sel && <circle r={r + stroke * 4} fill="none" stroke="#c1653f" strokeWidth={stroke * 2.5} />}
              </g>
            );
          })}
        </g>

        {/* Section letters, upright */}
        {design.sections.length > 1 &&
          design.sections.map((s) => {
            const c = s.ring.reduce((a, p) => [a[0] + p[0] / s.ring.length, a[1] + p[1] / s.ring.length], [0, 0]);
            return (
              <text
                key={s.index}
                x={c[0]}
                y={-c[1]}
                textAnchor="middle"
                dominantBaseline="middle"
                fontSize={view.w / 22}
                fontWeight={700}
                fill="#1d2a22"
                fillOpacity={0.35}
                pointerEvents="none"
              >
                {SECTION_LETTERS[s.index]}
              </text>
            );
          })}
      </svg>

      {/* North arrow and scale bar */}
      <div className="pointer-events-none absolute end-3 top-3 flex flex-col items-center rounded-lg bg-paper/90 px-2 py-1 text-[10px] font-semibold text-ink shadow-sm" dir="ltr">
        <svg width="18" height="22" viewBox="0 0 18 22">
          <path d="M9 1 L15 19 L9 15 L3 19 Z" fill="#1d2a22" />
        </svg>
        {props.labels.north}
      </div>
      <ScaleBar meters={scaleM} viewW={view.w} />
    </div>
  );
}

function Ground({ e, stroke, species, month }: { e: DesignElement; stroke: number; species: Map<string, Species>; month: number }) {
  switch (e.kind) {
    case "lawn":
      return <path d={polyD(e.poly!)} fill="url(#lawn)" stroke="#9fbb75" strokeWidth={stroke} />;
    case "plaza":
      return <path d={polyD(e.poly!)} fill="url(#plaza)" stroke="#c9bb9c" strokeWidth={stroke * 1.5} />;
    case "play":
      return <path d={polyD(e.poly!)} fill="url(#play)" stroke="#d59c66" strokeWidth={stroke * 1.5} />;
    case "sport":
      return (
        <g>
          <path d={polyD(e.poly!)} fill={GROUND.sport} stroke="#fff" strokeWidth={stroke * 2} />
        </g>
      );
    case "path":
      return (
        <g fill="none" strokeLinecap="round" strokeLinejoin="round">
          <path d={lineD(e.line!)} stroke={GROUND.pathEdge} strokeWidth={e.widthM! + stroke * 3} />
          <path d={lineD(e.line!)} stroke="url(#gravel)" strokeWidth={e.widthM!} />
        </g>
      );
    case "bed": {
      const s = species.get(e.speciesId!);
      const growing = s && (s.form === "groundcover" || s.phenology.blossom.includes(month) || s.phenology.fruit.includes(month));
      const fill = s?.form === "groundcover" ? (s.phenology.blossom.includes(month) && s.phenology.blossomColor ? s.phenology.blossomColor : "#7ea25b") : growing ? "#79a352" : "url(#rows)";
      return (
        <g>
          <path d={polyD(e.poly!)} fill="url(#rows)" stroke="#7d5f3d" strokeWidth={stroke} />
          {s?.form === "groundcover" || growing ? <path d={polyD(e.poly!)} fill={fill} fillOpacity={0.75} /> : null}
        </g>
      );
    }
    case "seat":
      return (
        <rect
          x={-0.9}
          y={-0.28}
          width={1.8}
          height={0.56}
          rx={0.1}
          fill="#7a5a3a"
          stroke="#4d3824"
          strokeWidth={stroke}
          transform={`translate(${e.xy![0]} ${e.xy![1]}) rotate(${((e.angle ?? 0) * 180) / Math.PI})`}
        />
      );
    case "focal":
      return (
        <g transform={`translate(${e.xy![0]} ${e.xy![1]})`}>
          <circle r={2.4} fill="#e8dfcc" stroke="#c9bb9c" strokeWidth={stroke * 1.5} />
          <circle r={1.6} fill="#8cc3d6" stroke="#5f9fb5" strokeWidth={stroke} />
        </g>
      );
    default:
      return null;
  }
}

function Bare({ r, id, stroke }: { r: number; id: string; stroke: number }) {
  const rand = seeded(hashOf(id));
  const n = 6;
  let d = "";
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rand() * 0.6;
    const ex = Math.cos(a) * r * (0.75 + rand() * 0.25);
    const ey = Math.sin(a) * r * (0.75 + rand() * 0.25);
    d += `M0 0L${ex.toFixed(2)} ${ey.toFixed(2)}`;
    const b = a + (rand() - 0.5) * 1.2;
    d += `M${(ex * 0.55).toFixed(2)} ${(ey * 0.55).toFixed(2)}L${(ex * 0.55 + Math.cos(b) * r * 0.35).toFixed(2)} ${(ey * 0.55 + Math.sin(b) * r * 0.35).toFixed(2)}`;
  }
  return (
    <g>
      <circle r={r} fill="rgba(120,100,70,0.08)" stroke="rgba(110,86,64,0.35)" strokeWidth={stroke} strokeDasharray={`${stroke * 3} ${stroke * 3}`} />
      <path d={d} stroke="#6e5640" strokeWidth={Math.max(stroke * 1.2, r * 0.035)} strokeLinecap="round" fill="none" />
    </g>
  );
}

function Dots({ r, id, n, size, color }: { r: number; id: string; n: number; size: number; color: string }) {
  const rand = seeded(hashOf(id));
  const dots: [number, number][] = [];
  for (let i = 0; i < Math.min(n, 60); i++) {
    const a = rand() * Math.PI * 2;
    const d = Math.sqrt(rand()) * r * 0.85;
    dots.push([Math.cos(a) * d, Math.sin(a) * d]);
  }
  return (
    <g fill={color} stroke="rgba(0,0,0,0.15)" strokeWidth={size * 0.15}>
      {dots.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={size} />
      ))}
    </g>
  );
}

function niceScale(m: number) {
  const steps = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000];
  return steps.reduce((best, s) => (Math.abs(s - m) < Math.abs(best - m) ? s : best), steps[0]);
}

function ScaleBar({ meters, viewW }: { meters: number; viewW: number }) {
  const pct = (meters / viewW) * 100;
  return (
    <div className="pointer-events-none absolute bottom-3 left-3 text-[10px] text-ink" style={{ width: `${pct}%` }} dir="ltr">
      <div className="rounded bg-paper/90 px-1 py-0.5 shadow-sm">
        <div className="h-1.5 border-x-2 border-b-2 border-ink" />
        <div className="mt-0.5 text-center">{meters} m</div>
      </div>
    </div>
  );
}

export type { DesignPlant };
