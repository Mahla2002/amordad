"use client";

import { useState } from "react";
import { getLabels } from "@/i18n/labels";
import { formatNumber, type Lang } from "@/i18n/locales";
import { getSite } from "@/i18n/site";
import type { PlantForm, Species } from "@/lib/types";
import { SpeciesDetail } from "./SpeciesDetail";

const FORMS: PlantForm[] = ["tree", "shrub", "groundcover"];
const WATER_DROPS = { very_low: 1, low: 2, medium: 3, high: 4 } as const;

export function SpeciesExplorer({ species, lang, accent }: { species: Species[]; lang: Lang; accent: string }) {
  const t = getSite(lang).plants;
  const L = getLabels(lang);
  const [form, setForm] = useState<PlantForm | "all">("all");
  const [selected, setSelected] = useState<Species | null>(null);
  const shown = species.filter((s) => form === "all" || s.form === form);

  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {(["all", ...FORMS] as const).map((f) => {
          const count = f === "all" ? species.length : species.filter((s) => s.form === f).length;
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
