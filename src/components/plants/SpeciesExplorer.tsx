"use client";

import { useState } from "react";
import { MonthChips } from "./MonthChips";
import { getLabels } from "@/i18n/labels";
import { formatNumber, type Lang } from "@/i18n/locales";
import { getPlan } from "@/i18n/plan";
import { getSite } from "@/i18n/site";
import { FALLBACK_CLIMATE } from "@/lib/assessment";
import { plantingMonths } from "@/lib/calendar";
import { crops } from "@/lib/data";
import type { PlantForm, Species, ZoneId } from "@/lib/types";
import { SpeciesDetail } from "./SpeciesDetail";

const FORMS: PlantForm[] = ["tree", "shrub", "groundcover", "crop"];
type Origin = "all" | "native" | "cultivated" | "harvest";
const WATER_DROPS = { very_low: 1, low: 2, medium: 3, high: 4 } as const;

export function SpeciesExplorer({
  species,
  lang,
  accent,
  zone,
  filters = false,
}: {
  species: Species[];
  lang: Lang;
  accent: string;
  /** Show planting months for this zone on each card. */
  zone?: ZoneId;
  /** Show search and origin filters (used on the all-plants page). */
  filters?: boolean;
}) {
  const t = getSite(lang).plants;
  const L = getLabels(lang);
  const tp = getPlan(lang);
  const [form, setForm] = useState<PlantForm | "all">("all");
  const [origin, setOrigin] = useState<Origin>("all");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Species | null>(null);
  const q = query.trim().toLowerCase();
  const byOrigin = species.filter((s) =>
    origin === "all"
      ? true
      : origin === "harvest"
        ? Boolean(s.crop)
        : origin === "cultivated"
          ? s.status === "cultivated" || s.form === "crop"
          : s.status !== "cultivated" && s.form !== "crop",
  );
  const matching = byOrigin.filter(
    (s) => !q || s.names.fa.includes(query.trim()) || s.names.en.toLowerCase().includes(q) || s.scientificName.toLowerCase().includes(q),
  );
  const shown = matching.filter((s) => form === "all" || s.form === form);

  return (
    <div>
      {filters && (
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.search}
            className="w-64 rounded-full border border-forest/20 bg-paper px-4 py-1.5 text-sm"
          />
          {(["all", "native", "cultivated", "harvest"] as const).map((o) => (
            <button
              key={o}
              onClick={() => setOrigin(o)}
              className={`rounded-full px-3 py-1.5 text-sm transition ${origin === o ? "bg-sage text-paper" : "bg-paper text-forest ring-1 ring-forest/15"}`}
            >
              {t.origins[o]}
            </button>
          ))}
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        {(["all", ...FORMS] as const).map((f) => {
          const count = f === "all" ? matching.length : matching.filter((s) => s.form === f).length;
          if (f !== "all" && !count) return null;
          return (
            <button
              key={f}
              onClick={() => setForm(f)}
              className={`rounded-full px-4 py-1.5 text-sm transition ${
                form === f ? "bg-forest text-sand" : "bg-sand text-forest hover:bg-forest/10"
              }`}
            >
              {f === "all" ? t.filterAll : L.forms[f]} <span className="opacity-60">{formatNumber(count, lang)}</span>
            </button>
          );
        })}
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {shown.map((s) => (
          <button
            key={s.id}
            onClick={() => setSelected(s)}
            className="group flex flex-col gap-3 rounded-2xl bg-paper p-5 text-start shadow-sm ring-1 ring-forest/10 transition hover:-translate-y-0.5 hover:shadow-md"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="font-display text-lg font-semibold text-forest">{s.names[lang]}</div>
                <div className="text-sm italic text-ink/60" dir="ltr">
                  {s.scientificName}
                </div>
              </div>
              <span className="mt-1 h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: accent }} />
            </div>
            <p className="line-clamp-2 text-sm leading-relaxed text-ink/75">{s.notes[lang]}</p>
            {zone && (
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-ink/60">
                <span>{tp.plantIn}:</span>
                <MonthChips months={plantingMonths(s, FALLBACK_CLIMATE[zone])} lang={lang} />
              </div>
            )}
            {s.crop && crops[s.crop] && (
              <div className="text-[11px] text-ink/60">
                {tp.yieldTitle}:{" "}
                <strong className="text-forest">
                  {crops[s.crop].unit === "m2" && crops[s.crop].max < 0.01
                    ? `${formatNumber(crops[s.crop].min * 1000, lang, 1)}–${formatNumber(crops[s.crop].max * 1000, lang, 1)} g/m²`
                    : `${formatNumber(crops[s.crop].min, lang, 1)}–${formatNumber(crops[s.crop].max, lang, 1)} kg${crops[s.crop].unit === "m2" ? "/m²" : ""}`}
                </strong>
              </div>
            )}
            <div className="mt-auto flex items-center justify-between text-xs text-ink/60">
              <span>
                {L.form[s.form]} · {L.leafHabit[s.leafHabit]}
              </span>
              <span className="flex items-center gap-0.5" title={L.waterNeed[s.waterNeed]}>
                {[1, 2, 3, 4].map((i) => (
                  <svg key={i} viewBox="0 0 10 14" className={`h-3 w-2.5 ${i <= WATER_DROPS[s.waterNeed] ? "text-sage" : "text-sage/20"}`}>
                    <path d="M5 0C5 0 0 6 0 9a5 5 0 0 0 10 0C10 6 5 0 5 0Z" fill="currentColor" />
                  </svg>
                ))}
              </span>
            </div>
          </button>
        ))}
      </div>

      {selected && <SpeciesDetail species={selected} lang={lang} onClose={() => setSelected(null)} />}
    </div>
  );
}
