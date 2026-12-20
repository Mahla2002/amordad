"use client";


import { getLabels } from "@/i18n/labels";
import { formatNumber, type Lang } from "@/i18n/locales";
import { getPlan } from "@/i18n/plan";
import type { PlanItem } from "@/lib/plan";
import { waterKnown } from "@/lib/recommend";
import type { PlantForm, SiteAssessment, Species, SpeciesScore } from "@/lib/types";
import type { PlanState } from "./Results";

const FORMS: PlantForm[] = ["tree", "shrub", "groundcover", "crop"];

export function PlanEditor({
  lang,
  site,
  ranked,
  items,
  setItems,
  plan,
  colorFor,
  water,
  onDetail,
}: {
  lang: Lang;
  site: SiteAssessment;
  ranked: SpeciesScore[];
  items: PlanItem[];
  setItems: (fn: (items: PlanItem[]) => PlanItem[]) => void;
  plan: PlanState;
  colorFor: (id: string) => string;
  water: { share: number; month: number | null; shortM3: number };
  onDetail: (s: Species) => void;
}) {
  const t = getPlan(lang);
  const L = getLabels(lang);
  const n = (x: number, d = 0) => formatNumber(x, lang, d);
  const { suggestion, blueprint } = plan;
  const byId = new Map(plan.species.map((s) => [s.id, s]));
  const available = ranked.filter((r) => !r.excluded && !items.some((i) => i.speciesId === r.species.id));
  const setCount = (id: string, count: number | null) =>
    setItems((list) => list.map((i) => (i.speciesId === id ? { ...i, count } : i)));
  const woody = plan.species.filter((s) => s.form === "tree" || s.form === "shrub");
  const total = woody.reduce((a, s) => a + (blueprint.counts[s.id] ?? 0), 0);
  const bedTotal = Object.values(blueprint.bedsM2 ?? {}).reduce((a, b) => a + b, 0);
  const tightMonth = suggestion.tightMonth ?? water.month;

  function why(s: Species, item: PlanItem): string {
    const sug = suggestion.suggestions.find((x) => x.speciesId === s.id);
    if (!sug) return "";
    const placed = blueprint.counts[s.id] ?? 0;
    if (item.count != null) {
      const short = item.count > placed && s.form !== "crop" && s.form !== "groundcover";
      return `${t.manual}${short ? ` ${t.shortfall.replace("{n}", n(placed))}` : ""}`;
    }
    const text = t.limits[sug.limit]
      .replace("{n}", n(sug.spaceCount))
      .replace("{space}", n(sug.spaceCount))
      .replace("{s}", n(sug.spacingM, 1))
      .replace("{area}", n(sug.bedM2 ?? 0))
      .replace("{pct}", n(Math.round(suggestion.waterScale * 100)))
      .replace("{month}", tightMonth ? L.monthsLong[tightMonth - 1] : "");
    return text;
  }

  return (
    <div id="plan" className="rounded-3xl bg-sand/50 p-5 md:p-7">
      <h2 className="font-display text-3xl font-bold text-forest">{t.planTitle}</h2>
      <p className="mt-2 max-w-3xl text-sm text-ink/65">{t.planHelp}</p>

      <div className="mt-5 overflow-x-auto rounded-2xl bg-paper ring-1 ring-forest/10">
        <table className="w-full min-w-[640px] text-sm">
          <thead>
            <tr className="border-b border-forest/10 bg-sand/60 text-start text-xs text-ink/65">
              <th className="p-3 text-start font-medium">{t.plant}</th>
              <th className="p-3 text-start font-medium">{t.suggested}</th>
              <th className="p-3 text-start font-medium">{t.yourNumber}</th>
              <th className="p-3 text-start font-medium">{t.why}</th>
              <th className="p-3" />
            </tr>
          </thead>
          <tbody>
            {items.map((item) => {
              const s = byId.get(item.speciesId);
              if (!s) return null;
              const sug = suggestion.suggestions.find((x) => x.speciesId === s.id);
              const value = item.count ?? sug?.count ?? 0;
              const bed = s.form === "crop" || s.form === "groundcover";
              // Beds are edited by area: a count of thousands of seedlings means little to most people.
              const per = s.form === "crop" ? s.spacingM ** 2 : Math.PI * (s.canopyDiameterM / 2) ** 2;
              const shown = bed ? Math.round(value * per) : value;
              return (
                <tr key={s.id} className="border-b border-forest/5 align-top">
                  <td className="p-3">
                    <button onClick={() => onDetail(s)} className="flex items-center gap-2 text-start">
                      <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: colorFor(s.id) }} />
                      <span>
                        <span className="block font-medium text-forest">{s.names[lang]}</span>
                        <span className="text-xs text-ink/50">{L.form[s.form]}</span>
                      </span>
                    </button>
                  </td>
                  <td className="p-3 tabular-nums text-ink/70">
                    {bed ? `${n(sug?.bedM2 ?? 0)} m²` : n(sug?.count ?? 0)}
                    {bed && (
                      <span className="block text-[11px] text-ink/45">
                        ≈ {n(sug?.count ?? 0)} {t.plantsShort}
                      </span>
                    )}
                  </td>
                  <td className="p-3">
                    <span className="flex items-center gap-1">
                    <input
                      type="number"
                      min={0}
                      value={shown}
                      onChange={(e) => {
                        const v = Math.max(0, Number(e.target.value) || 0);
                        setCount(s.id, bed ? Math.round(v / per) : Math.round(v));
                      }}
                      className={`w-24 rounded-lg border px-2 py-1 tabular-nums ${item.count != null ? "border-clay/50 bg-clay/5" : "border-forest/15 bg-paper"}`}
                      aria-label={`${t.yourNumber}: ${s.names[lang]}`}
                    />
                    {bed && <span className="text-xs text-ink/50">m²</span>}
                    </span>
                    {item.count != null && (
                      <button onClick={() => setCount(s.id, null)} className="mt-1 block text-[11px] text-forest hover:underline">
                        {t.useSuggestion}
                      </button>
                    )}
                  </td>
                  <td className="max-w-sm p-3 text-xs leading-relaxed text-ink/70">{why(s, item)}</td>
                  <td className="p-3 text-end">
                    <button
                      onClick={() => setItems((list) => list.filter((i) => i.speciesId !== s.id))}
                      className="text-xs text-ink/45 hover:text-clay"
                    >
                      {t.removePlant}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <select
          value=""
          onChange={(e) => e.target.value && setItems((list) => [...list, { speciesId: e.target.value, count: null }])}
          className="rounded-full border border-forest/25 bg-paper px-4 py-2 text-sm text-forest"
          aria-label={t.addPlant}
        >
          <option value="">+ {t.addPlant}</option>
          {FORMS.map((f) => {
            const list = available.filter((r) => r.species.form === f);
            if (!list.length) return null;
            return (
              <optgroup key={f} label={L.forms[f]}>
                {list.map((r) => (
                  <option key={r.species.id} value={r.species.id}>
                    {r.species.names[lang]} · {n(r.score)}
                  </option>
                ))}
              </optgroup>
            );
          })}
        </select>
        <span className="text-sm text-ink/65">
          {t.totalPlants}: <strong className="text-forest">{n(total)}</strong>
          {bedTotal > 0 && (
            <>
              {" · "}
              {t.bedsTotal}: <strong className="text-forest">{n(bedTotal)} m²</strong>
            </>
          )}
        </span>
      </div>

      {waterKnown(site) && (
        <p
          className={`mt-4 rounded-xl p-3 text-sm ${water.share < 0.995 ? "bg-clay/10 text-clay" : "bg-forest/10 text-forest"}`}
        >
          {water.share < 0.995 && water.month
            ? t.overWater
                .replace("{pct}", n(Math.round((1 / Math.max(water.share, 0.01) - 1) * 100)))
                .replace("{month}", L.monthsLong[water.month - 1])
            : t.waterFits}{" "}
          <span className="text-ink/55">{t.waterNote}</span>
        </p>
      )}
    </div>
  );
}
