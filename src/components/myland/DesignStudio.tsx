"use client";

import dynamic from "next/dynamic";
import { useMemo, useState } from "react";
import { getLabels } from "@/i18n/labels";
import { formatNumber, type Lang } from "@/i18n/locales";
import { getMyLand } from "@/i18n/myland";
import { getPlan } from "@/i18n/plan";
import { CONCEPT_TEXT, getStudio } from "@/i18n/studio";
import type { LandAnalysis } from "@/lib/analysis";
import { plotRing } from "@/lib/analysis";
import { generateDesign, roleOf, SPLITS, type Design, type Edit, type MixItem, type Split, type XY } from "@/lib/design";
import { conflicts, rankConcepts, type ConceptId, type Purpose } from "@/lib/purposes";
import type { PlantInstance } from "@/lib/forecast";
import type { MonthlyClimate, SiteAssessment, Species } from "@/lib/types";
import { leafColor } from "./plantLook";
import type { Tool } from "./PlanView";

const PlanView = dynamic(() => import("./PlanView"), { ssr: false, loading: () => <div className="h-full w-full animate-pulse rounded-2xl bg-sand" /> });
const Scene3D = dynamic(() => import("./Scene3D"), { ssr: false, loading: () => <div className="h-full w-full animate-pulse rounded-2xl bg-sand" /> });

export interface StudioState {
  split: Split;
  concepts: ConceptId[];
  mix: MixItem[];
  edits: Edit[];
  seed: number;
}

interface Props {
  lang: Lang;
  site: SiteAssessment;
  analysis: LandAnalysis;
  purpose: Purpose;
  priorities: string[];
  state: StudioState;
  setState: (fn: (s: StudioState) => StudioState) => void;
  design: Design;
  baseMix: MixItem[];
  species: Map<string, Species>;
  existing: { id: string; xy: XY; r: number }[];
  instances: PlantInstance[];
  boundary: [number, number][];
}

const SEASON_MONTH = { spring: 4, summer: 7, autumn: 11, winter: 1 } as const;
const LETTERS = ["A", "B", "C", "D"];

export function DesignStudio(props: Props) {
  const { lang, site, analysis, purpose, state, setState, design, species } = props;
  const t = getStudio(lang);
  const tm = getMyLand(lang);
  const tp = getPlan(lang);
  const L = getLabels(lang);
  const ct = CONCEPT_TEXT[lang];
  const n = (x: number, d = 0) => formatNumber(x, lang, d);
  const fill = (s: string, v: Record<string, string | number>) => Object.entries(v).reduce((acc, [k, x]) => acc.replaceAll(`{${k}}`, String(x)), s);

  const [tool, setTool] = useState<Tool>("select");
  const [selected, setSelected] = useState<string | null>(null);
  const [active, setActive] = useState(0);
  const [month, setMonth] = useState(4);
  const [year, setYear] = useState(15);
  const [view, setView] = useState<"plan" | "3d">("plan");
  const [addId, setAddId] = useState<string>("");

  const ring = useMemo(() => plotRing(site), [site]);
  const ranked = useMemo(() => rankConcepts(purpose, props.priorities), [purpose, props.priorities]);
  const suitable = useMemo(() => analysis.suitable.map((p) => p.score.species), [analysis]);

  // Thumbnails of every concept for the whole plot with the starting mix (computed once per purpose).
  const thumbs = useMemo(() => {
    const m = new Map<ConceptId, Design>();
    for (const r of ranked) m.set(r.id, generateDesign({ site, purpose, split: "whole", concepts: [r.id], mix: props.baseMix, species, seed: 3 }));
    return m;
  }, [ranked, site, purpose, props.baseMix, species]);

  const inMix = new Set(state.mix.map((m) => m.speciesId));
  const woodyMix = state.mix.filter((m) => {
    const s = species.get(m.speciesId);
    return s && s.form !== "crop" && s.form !== "groundcover";
  });
  const addChoice = addId && inMix.has(addId) ? addId : (woodyMix[0]?.speciesId ?? "");
  const sel = design.plants.find((p) => p.id === selected) ?? null;
  const sectionCount = design.sections.length;
  const activeSection = Math.min(active, sectionCount - 1);

  const setConcept = (c: ConceptId) =>
    setState((s) => {
      const concepts = [...s.concepts];
      while (concepts.length < sectionCount) concepts.push(concepts[0] ?? c);
      if (sectionCount === 1) concepts[0] = c;
      else concepts[activeSection] = c;
      // Hand edits in the rebuilt section no longer apply.
      const edits = s.edits.filter((e) => !(("id" in e && e.id.startsWith(`${activeSection}:`)) || (sectionCount === 1 && e.op !== "add")));
      return { ...s, concepts, edits };
    });
  const setSplit = (split: Split) => setState((s) => ({ ...s, split, edits: [], concepts: Array(4).fill(s.concepts[0]) }));
  const setCount = (id: string, count: number | null) => setState((s) => ({ ...s, mix: s.mix.map((m) => (m.speciesId === id ? { ...m, count } : m)), edits: [] }));
  const removeFromMix = (id: string) => setState((s) => ({ ...s, mix: s.mix.filter((m) => m.speciesId !== id), edits: s.edits.filter((e) => !("speciesId" in e && e.speciesId === id)) }));
  const addToMix = (id: string) => setState((s) => (s.mix.some((m) => m.speciesId === id) ? s : { ...s, mix: [...s.mix, { speciesId: id, count: null }], edits: [] }));
  const edit = (e: Edit) => setState((s) => ({ ...s, edits: [...s.edits, e] }));

  const known = analysis.water.known;
  const annual = design.monthlyM3.reduce((a, b) => a + b, 0);
  const peak = Math.max(...design.monthlyM3);
  const peakMonth = design.monthlyM3.indexOf(peak) + 1;
  const woodyCount = Object.values(design.counts).reduce((a, b) => a + b, 0);

  return (
    <section className="border-t border-forest/10 bg-paper">
      <div className="mx-auto max-w-7xl px-5 py-12">
        <div className="mb-2 inline-flex items-center gap-2 rounded-full bg-clay/10 px-3 py-1 text-xs font-semibold text-clay">
          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-clay text-[11px] text-paper">4</span>
          {t.steps[3]}
        </div>
        <h2 className="font-display text-3xl font-bold text-forest">{t.studioTitle}</h2>
        <p className="mt-2 max-w-3xl text-sm text-ink/70">{t.studioIntro}</p>

        {/* The recommended layout for this purpose, and why. */}
        {(() => {
          const best = ranked[0];
          const d = thumbs.get(best.id);
          if (!d) return null;
          const trees = Object.values(d.counts).reduce((a, b) => a + b, 0);
          const usingBest = state.split === "whole" && state.concepts[0] === best.id;
          return (
            <div className="mt-6 grid gap-4 rounded-2xl bg-forest p-5 text-sand md:grid-cols-[1fr_auto] md:items-center">
              <div>
                <div className="text-xs font-semibold uppercase tracking-wide text-sand/70">{fill(t.recFor, { purpose: purpose.name[lang] })}</div>
                <div className="mt-1 font-display text-2xl font-bold">{ct[best.id].name}</div>
                <p className="mt-2 max-w-3xl text-sm leading-relaxed text-sand/90">{purpose.why[lang]}</p>
                <p className="mt-2 text-sm text-sand/80">
                  {fill(t.recNumbers, { trees: n(trees), cover: n(Math.round(d.coverPct)), water: n(Math.round(d.monthlyM3.reduce((a, b) => a + b, 0))) })}{" "}
                  {!known ? "" : d.overWater ? t.recOver : d.waterScale < 1 ? t.recThinned : t.recFits}
                </p>
              </div>
              {!usingBest && (
                <button
                  onClick={() => setState((s) => ({ ...s, split: "whole", concepts: [best.id], mix: props.baseMix, edits: [] }))}
                  className="rounded-full bg-sand px-5 py-2.5 text-sm font-medium text-forest hover:bg-paper"
                >
                  {t.recUse}
                </button>
              )}
            </div>
          );
        })()}

        {/* Concepts */}
        <h3 className="mt-8 font-display text-xl font-semibold text-forest">{t.conceptsTitle}</h3>
        <div className="mt-3 flex snap-x gap-3 overflow-x-auto pb-3">
          {ranked.map((r) => {
            const on = (state.concepts[activeSection] ?? state.concepts[0]) === r.id;
            return (
              <article
                key={r.id}
                className={`flex w-72 shrink-0 snap-start flex-col rounded-2xl bg-white p-3 ring-1 transition ${on ? "ring-2 ring-clay" : "ring-forest/10 hover:ring-forest/30"}`}
              >
                <button onClick={() => setConcept(r.id)} className="text-start">
                  <Thumb design={thumbs.get(r.id)!} ring={ring} species={species} />
                  <div className="mt-2 flex items-center justify-between gap-2">
                    <h4 className="font-display font-semibold text-forest">{ct[r.id].name}</h4>
                    <span className="text-xs text-ink/55">
                      {t.match} {n(r.score)}%
                    </span>
                  </div>
                  {r.recommended && <span className="mt-1 inline-block rounded-full bg-clay px-2 py-0.5 text-[10px] font-semibold text-paper">{t.recommended}</span>}
                </button>
                <p className="mt-2 text-xs leading-relaxed text-ink/75">{ct[r.id].logic}</p>
                <p className="mt-2 text-[11px] leading-snug text-forest">
                  <strong>{t.pros}:</strong> {ct[r.id].pros}
                </p>
                <p className="mt-1 text-[11px] leading-snug text-clay">
                  <strong>{t.cons}:</strong> {ct[r.id].cons}
                </p>
                <button
                  onClick={() => setConcept(r.id)}
                  className={`mt-auto self-start rounded-full px-3 py-1 text-xs ${on ? "bg-clay text-paper" : "bg-forest text-sand hover:bg-forest-deep"}`}
                  style={{ marginTop: 10 }}
                >
                  {on ? "✓ " : ""}
                  {sectionCount > 1 ? fill(t.applyTo, { s: LETTERS[activeSection] }) : t.apply}
                </button>
              </article>
            );
          })}
        </div>

        <div className="mt-6 grid gap-5 xl:grid-cols-[1fr_380px]">
          {/* Canvas */}
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex rounded-full bg-sand p-1 text-sm">
                {(["plan", "3d"] as const).map((v) => (
                  <button key={v} onClick={() => setView(v)} className={`rounded-full px-4 py-1.5 ${view === v ? "bg-forest text-sand" : "text-forest"}`}>
                    {v === "plan" ? t.plan : t.view3d}
                  </button>
                ))}
              </div>
              {view === "plan" && (
                <div className="flex rounded-full bg-sand p-1 text-sm">
                  {(["select", "add", "remove"] as Tool[]).map((x) => (
                    <button key={x} onClick={() => setTool(x)} className={`rounded-full px-3 py-1.5 ${tool === x ? "bg-clay text-paper" : "text-forest"}`}>
                      {t.tools[x]}
                    </button>
                  ))}
                </div>
              )}
              {view === "plan" && tool === "add" && (
                <select value={addChoice} onChange={(e) => setAddId(e.target.value)} aria-label={t.addWhich} className="rounded-full border border-forest/20 bg-white px-3 py-1.5 text-sm">
                  {woodyMix.map((m) => (
                    <option key={m.speciesId} value={m.speciesId}>
                      {species.get(m.speciesId)?.names[lang]}
                    </option>
                  ))}
                </select>
              )}
              <button onClick={() => setState((s) => ({ ...s, seed: s.seed + 1, edits: [] }))} className="rounded-full px-3 py-1.5 text-sm text-forest ring-1 ring-forest/25 hover:bg-forest/5">
                ↻ {t.variation}
              </button>
              {state.edits.length > 0 && (
                <>
                  <button onClick={() => setState((s) => ({ ...s, edits: s.edits.slice(0, -1) }))} className="rounded-full px-3 py-1.5 text-sm text-forest ring-1 ring-forest/25 hover:bg-forest/5">
                    ↶ {t.undo}
                  </button>
                  <button onClick={() => setState((s) => ({ ...s, edits: [] }))} className="text-xs text-ink/55 underline-offset-4 hover:underline">
                    {fill(t.edits, { n: n(state.edits.length) })} · {t.clearEdits}
                  </button>
                </>
              )}
            </div>

            <div className="h-[560px] overflow-hidden rounded-2xl ring-1 ring-forest/15 md:h-[640px]">
              {view === "plan" ? (
                <PlanView
                  design={design}
                  ring={ring}
                  species={species}
                  existing={props.existing}
                  month={month}
                  year={year}
                  climate={site.climate}
                  tool={tool}
                  selectedId={selected}
                  activeSection={sectionCount > 1 ? activeSection : null}
                  onSelect={setSelected}
                  onAdd={(xy) => addChoice && edit({ op: "add", id: `m${Date.now().toString(36)}${Math.round(Math.random() * 1e4)}`, speciesId: addChoice, xy })}
                  onRemove={(id) => edit({ op: "remove", id })}
                  onMove={(id, xy) => edit({ op: "move", id, xy })}
                  onSection={setActive}
                  labels={{ north: t.north, sections: LETTERS }}
                />
              ) : (
                <Scene3D
                  plants={props.instances}
                  groundcover={Object.entries(design.bedsM2).map(([id, m2]) => ({ species: species.get(id)!, count: Math.round(m2 / Math.max(0.01, species.get(id)!.spacingM ** 2)) }))}
                  boundary={props.boundary}
                  centroid={site.centroid}
                  year={year}
                  month={month}
                  climate={site.climate}
                  elements={design.elements}
                  bedsM2={design.bedsM2}
                  lang={lang}
                  labels={{
                    planned: tm.planned,
                    existing: tm.existing,
                    age: tm.ageNow,
                    height: tm.heightNow,
                    canopy: tm.canopyNow,
                    yrs: tm.yearsShort,
                    blossom: tp.legendBlossom,
                    fruit: tp.legendFruit,
                    bare: tp.legendBare,
                  }}
                />
              )}
            </div>

            {/* Season and age */}
            <div className="grid gap-3 md:grid-cols-2">
              <div className="rounded-2xl bg-sand/50 p-3">
                <div className="flex gap-1.5">
                  {(Object.keys(SEASON_MONTH) as (keyof typeof SEASON_MONTH)[]).map((s) => (
                    <button
                      key={s}
                      onClick={() => setMonth(SEASON_MONTH[s])}
                      className={`flex-1 rounded-full px-2 py-1 text-xs ${SEASON_MONTH[s] === month ? "bg-forest text-sand" : "bg-paper text-forest ring-1 ring-forest/15"}`}
                    >
                      {tm.seasons[s]}
                    </button>
                  ))}
                </div>
                <div className="mt-2 grid grid-cols-12 gap-0.5" dir="ltr">
                  {L.months.map((m, i) => (
                    <button
                      key={m}
                      onClick={() => setMonth(i + 1)}
                      title={L.monthsAlt[i] || L.monthsLong[i]}
                      className={`rounded py-0.5 text-[10px] ${month === i + 1 ? "bg-sage text-paper" : "bg-paper text-ink/60"}`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>
              <label className="flex flex-col justify-center gap-1 rounded-2xl bg-sand/50 p-3 text-xs">
                <span className="flex justify-between">
                  <span className="text-ink/65">{t.years}</span>
                  <strong className="text-forest">{fill(t.yearsAfter, { n: n(year) })}</strong>
                </span>
                <input type="range" min={0} max={40} value={year} onChange={(e) => setYear(Number(e.target.value))} className="w-full accent-[#1e4a2f]" dir="ltr" />
              </label>
            </div>
            <Legend lang={lang} design={design} species={species} />
            <p className="text-[11px] text-ink/50">{t.editNote}</p>
          </div>

          {/* Side panel */}
          <aside className="flex flex-col gap-4">
            <Status
              lang={lang}
              rows={[
                [t.status.trees, n(woodyCount)],
                [t.status.cover, `${n(design.coverPct)}%`],
                [t.status.water, `${n(annual)} m³`],
                [t.status.peak, `${L.monthsLong[peakMonth - 1]} · ${n(peak, 1)} m³`],
              ]}
              note={
                !known
                  ? t.status.unknown
                  : design.overWater
                    ? `✕ ${t.status.over}`
                    : design.waterScale < 1
                      ? `◐ ${fill(t.status.thinned, { pct: n(Math.round(design.waterScale * 100)) })}`
                      : `✓ ${t.status.fits}`
              }
              tone={!known ? "neutral" : design.overWater ? "bad" : design.waterScale < 1 ? "warn" : "good"}
              capacity={fill(t.status.capacity, { max: n(analysis.capacity.maxSustainable), bal: n(analysis.capacity.balanced) })}
              time={fill(t.status.time, { ms: n(design.ms) })}
            />

            {sel && (
              <div className="rounded-2xl bg-white p-4 ring-2 ring-clay/40">
                <div className="text-xs font-semibold text-clay">{t.selectedTitle}</div>
                <div className="mt-1 font-display font-semibold text-forest">{species.get(sel.speciesId)?.names[lang]}</div>
                <div className="text-[11px] text-ink/55">{t.roles[sel.role]}</div>
                <label className="mt-2 flex flex-col gap-1 text-xs">
                  <span className="text-ink/60">{t.replaceWith}</span>
                  <select
                    value={sel.speciesId}
                    onChange={(e) => edit({ op: "replace", id: sel.id, speciesId: e.target.value })}
                    className="rounded-lg border border-forest/15 bg-paper px-2 py-1 text-sm"
                  >
                    {suitable
                      .filter((s) => s.form === "tree" || s.form === "shrub")
                      .map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.names[lang]}
                        </option>
                      ))}
                  </select>
                </label>
                <button
                  onClick={() => {
                    edit({ op: "remove", id: sel.id });
                    setSelected(null);
                  }}
                  className="mt-2 text-xs text-clay underline-offset-4 hover:underline"
                >
                  {t.deleteTree}
                </button>
              </div>
            )}

            {/* Sections */}
            <div className="rounded-2xl bg-white p-4 ring-1 ring-forest/10">
              <h4 className="font-display font-semibold text-forest">{t.sectionsTitle}</h4>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {SPLITS.map((s) => (
                  <button key={s} onClick={() => setSplit(s)} className={`rounded-full px-3 py-1 text-xs ${state.split === s ? "bg-forest text-sand" : "bg-sand/70 text-forest"}`}>
                    {t.split[s]}
                  </button>
                ))}
              </div>
              {sectionCount > 1 && (
                <>
                  <p className="mt-2 text-[11px] text-ink/55">{t.sectionHelp}</p>
                  <ul className="mt-2 flex flex-col gap-1.5">
                    {design.sections.map((s) => (
                      <li key={s.index}>
                        <button
                          onClick={() => setActive(s.index)}
                          className={`flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-start text-sm ${activeSection === s.index ? "bg-clay/10 ring-1 ring-clay/40" : "bg-sand/40"}`}
                        >
                          <span className="font-bold text-ink/70">{LETTERS[s.index]}</span>
                          <span className="flex-1 text-forest">{ct[s.concept].name}</span>
                          <span className="text-[11px] text-ink/50">{n(s.areaM2)} m²</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>

            {/* Mix */}
            <div className="rounded-2xl bg-white p-4 ring-1 ring-forest/10">
              <h4 className="font-display font-semibold text-forest">{t.mixTitle}</h4>
              <p className="text-[11px] text-ink/55">{t.mixHelp}</p>
              <ul className="mt-2 flex flex-col gap-1.5">
                {state.mix.map((m) => {
                  const s = species.get(m.speciesId);
                  if (!s) return null;
                  const role = roleOf(s);
                  const bed = role === "bed" || role === "ground";
                  const placed = bed ? design.bedsM2[s.id] ?? 0 : design.counts[s.id] ?? 0;
                  const bad = conflicts(s, purpose);
                  return (
                    <li key={m.speciesId} className="flex items-center gap-2 rounded-lg bg-sand/40 px-2 py-1.5">
                      <span className="h-3 w-3 shrink-0 rounded-full ring-1 ring-ink/10" style={{ backgroundColor: leafColor(s) }} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm text-ink">{s.names[lang]}</span>
                        <span className="block text-[10px] text-ink/55">
                          {t.roles[role]} · {n(placed)} {bed ? "m²" : t.placed}
                          {bad.length > 0 && <span className="text-clay"> · {t.conflict}</span>}
                        </span>
                      </span>
                      <input
                        type="number"
                        min={0}
                        value={m.count ?? ""}
                        placeholder={t.auto}
                        onChange={(e) => setCount(m.speciesId, e.target.value === "" ? null : Math.max(0, Number(e.target.value)))}
                        className="w-16 rounded-md border border-forest/15 bg-paper px-1.5 py-0.5 text-sm"
                        aria-label={s.names[lang]}
                      />
                      <button onClick={() => removeFromMix(m.speciesId)} className="text-ink/40 hover:text-clay" aria-label={t.remove}>
                        ✕
                      </button>
                    </li>
                  );
                })}
              </ul>
              <select
                value=""
                onChange={(e) => e.target.value && addToMix(e.target.value)}
                className="mt-2 w-full rounded-lg border border-forest/15 bg-paper px-2 py-1.5 text-sm"
                aria-label={t.addToMix}
              >
                <option value="">{t.addToMix}</option>
                {(["tree", "shrub", "groundcover", "crop"] as const).map((f) => (
                  <optgroup key={f} label={L.form[f]}>
                    {suitable
                      .filter((s) => s.form === f && !inMix.has(s.id))
                      .map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.names[lang]}
                          {conflicts(s, purpose).length ? ` (${t.conflict})` : ""}
                        </option>
                      ))}
                  </optgroup>
                ))}
              </select>
            </div>
          </aside>
        </div>
      </div>
    </section>
  );
}

function Status({ lang, rows, note, tone, capacity, time }: { lang: Lang; rows: [string, string][]; note: string; tone: "good" | "warn" | "bad" | "neutral"; capacity: string; time: string }) {
  const toneCls = tone === "good" ? "bg-forest/10 text-forest" : tone === "warn" ? "bg-ochre/20 text-ink" : tone === "bad" ? "bg-clay/15 text-clay" : "bg-sand text-ink/70";
  return (
    <div className="rounded-2xl bg-white p-4 ring-1 ring-forest/10" dir={lang === "fa" ? "rtl" : "ltr"}>
      <dl className="grid grid-cols-2 gap-2">
        {rows.map(([k, v]) => (
          <div key={k} className="rounded-lg bg-sand/40 px-2 py-1.5">
            <dt className="text-[10px] text-ink/55">{k}</dt>
            <dd className="font-display text-base font-bold text-forest">{v}</dd>
          </div>
        ))}
      </dl>
      <p className={`mt-2 rounded-lg px-2 py-1.5 text-xs font-medium ${toneCls}`}>{note}</p>
      <p className="mt-1.5 text-[11px] text-ink/55">{capacity}</p>
      <p className="text-[10px] text-ink/40">{time}</p>
    </div>
  );
}

function Legend({ lang, design, species }: { lang: Lang; design: Design; species: Map<string, Species> }) {
  const t = getStudio(lang);
  const n = (x: number) => formatNumber(x, lang);
  const kinds = new Set(design.elements.map((e) => e.kind));
  const swatch: Record<string, string> = { lawn: "#b9d08f", plaza: "#e8dfcc", play: "#efc79c", path: "#ece2cc", seat: "#7a5a3a", bed: "#a98458", focal: "#8cc3d6" };
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1.5 rounded-2xl bg-sand/40 p-3 text-[11px] text-ink/75">
      <strong className="text-forest">{t.legend}:</strong>
      {Object.entries(design.counts).map(([id, c]) => {
        const s = species.get(id);
        return s ? (
          <span key={id} className="flex items-center gap-1">
            <span className="h-3 w-3 rounded-full ring-1 ring-ink/15" style={{ backgroundColor: leafColor(s) }} />
            {s.names[lang]} ({n(c)})
          </span>
        ) : null;
      })}
      {(Object.keys(t.legendItems) as (keyof typeof t.legendItems)[])
        .filter((k) => kinds.has(k))
        .map((k) => (
          <span key={k} className="flex items-center gap-1">
            <span className="h-3 w-3 rounded-sm ring-1 ring-ink/15" style={{ backgroundColor: swatch[k] }} />
            {t.legendItems[k]}
          </span>
        ))}
    </div>
  );
}

function Thumb({ design, ring, species }: { design: Design; ring: XY[]; species: Map<string, Species> }) {
  const xs = ring.map((p) => p[0]);
  const ys = ring.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const pad = (x1 - x0) * 0.03;
  const vb = `${x0 - pad} ${-y1 - pad} ${x1 - x0 + 2 * pad} ${y1 - y0 + 2 * pad}`;
  const d = (pts: XY[], close = true) => `M${pts.map((p) => `${p[0].toFixed(1)} ${(-p[1]).toFixed(1)}`).join("L")}${close ? "Z" : ""}`;
  const w = (x1 - x0) / 200;
  return (
    <svg viewBox={vb} className="h-36 w-full rounded-xl bg-[#f4efe2]" preserveAspectRatio="xMidYMid meet" aria-hidden>
      <path d={d(ring)} fill="#dfe3c4" stroke="#2c3b2e" strokeWidth={w * 2} />
      {design.elements.map((e, i) =>
        e.kind === "path" ? (
          <path key={i} d={d(e.line!, false)} fill="none" stroke="#ece2cc" strokeWidth={e.widthM} strokeLinecap="round" />
        ) : e.poly ? (
          <path key={i} d={d(e.poly)} fill={e.kind === "bed" ? "#a98458" : e.kind === "plaza" ? "#e8dfcc" : e.kind === "play" ? "#efc79c" : "#b9d08f"} />
        ) : null,
      )}
      {design.plants.map((p) => {
        const s = species.get(p.speciesId)!;
        return <circle key={p.id} cx={p.xy[0]} cy={-p.xy[1]} r={p.r * 0.9} fill={leafColor(s)} fillOpacity={0.9} />;
      })}
    </svg>
  );
}

export type { MonthlyClimate };
