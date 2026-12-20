"use client";

import { formatNumber, type Lang } from "@/i18n/locales";
import { getPlan } from "@/i18n/plan";
import { getStudio } from "@/i18n/studio";
import { PRIORITIES } from "@/lib/plan";
import { getPurpose, matchPurpose, PURPOSE_GROUPS, PURPOSES } from "@/lib/purposes";
import type { Priority } from "@/lib/types";
import { StepTag } from "./AnalysisReport";

interface Props {
  lang: Lang;
  purposeId: string;
  setPurposeId: (id: string) => void;
  custom: string;
  setCustom: (s: string) => void;
  priorities: Priority[];
  setPriorities: (p: Priority[]) => void;
  onGenerate: () => void;
  generated: boolean;
}

export function PurposeStep({ lang, purposeId, setPurposeId, custom, setCustom, priorities, setPriorities, onGenerate, generated }: Props) {
  const t = getStudio(lang);
  const tp = getPlan(lang);
  const n = (x: number) => formatNumber(x, lang);
  const purpose = getPurpose(purposeId);
  const toggle = (p: Priority) => setPriorities(priorities.includes(p) ? priorities.filter((x) => x !== p) : [...priorities, p]);
  return (
    <section className="border-t border-forest/10 bg-sand/50">
      <div className="mx-auto max-w-6xl px-5 py-12">
        <StepTag n={3} label={t.steps[2]} />
        <h2 className="font-display text-3xl font-bold text-forest">{t.purposeTitle}</h2>
        <p className="mt-2 max-w-3xl text-sm text-ink/70">{t.purposeIntro}</p>

        <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_360px]">
          <div className="flex flex-col gap-5">
            {PURPOSE_GROUPS.map((g) => (
              <div key={g}>
                <h3 className="mb-2 text-sm font-semibold text-forest">{t.groups[g]}</h3>
                <div className="flex flex-wrap gap-2">
                  {PURPOSES.filter((p) => p.group === g).map((p) => (
                    <button
                      key={p.id}
                      onClick={() => {
                        setPurposeId(p.id);
                        setCustom("");
                      }}
                      aria-pressed={purposeId === p.id}
                      className={`rounded-full px-3.5 py-1.5 text-sm transition ${
                        purposeId === p.id ? "bg-forest text-sand shadow-sm" : "bg-paper text-forest ring-1 ring-forest/15 hover:bg-forest/5"
                      }`}
                    >
                      {p.name[lang]}
                    </button>
                  ))}
                </div>
              </div>
            ))}
            <label className="flex flex-col gap-1.5">
              <span className="text-sm font-semibold text-forest">{t.custom}</span>
              <input
                value={custom}
                onChange={(e) => {
                  setCustom(e.target.value);
                  if (e.target.value.trim().length > 2) setPurposeId(matchPurpose(e.target.value).id);
                }}
                placeholder={t.customPlaceholder}
                className="rounded-xl border border-forest/15 bg-paper px-3 py-2 text-sm"
              />
              {custom.trim().length > 2 && (
                <span className="text-xs text-ink/60">
                  {t.customMatch}: <strong className="text-forest">{purpose.name[lang]}</strong>
                </span>
              )}
            </label>
          </div>

          <aside className="flex flex-col gap-4 lg:sticky lg:top-20 lg:self-start">
            <div className="rounded-2xl bg-paper p-5 ring-1 ring-forest/10">
              <div className="text-xs font-semibold uppercase tracking-wide text-clay">{t.strategy}</div>
              <div className="mt-1 font-display text-xl font-bold text-forest">{custom.trim() || purpose.name[lang]}</div>
              <p className="mt-2 text-sm leading-relaxed text-ink/75">{purpose.strategy[lang]}</p>
              {purpose.profile.avoid.length > 0 && (
                <div className="mt-3 text-xs text-ink/65">
                  {t.avoidTitle}:{" "}
                  {purpose.profile.avoid.map((a) => (
                    <span key={a} className="me-1 inline-block rounded-full bg-clay/10 px-2 py-0.5 text-clay">
                      {t.avoid[a]}
                    </span>
                  ))}
                </div>
              )}
            </div>
            <div className="rounded-2xl bg-paper p-5 ring-1 ring-forest/10">
              <div className="text-sm font-semibold text-forest">{t.priorities}</div>
              <div className="mt-2 flex flex-wrap gap-2">
                {PRIORITIES.map((p) => {
                  const i = priorities.indexOf(p);
                  return (
                    <button
                      key={p}
                      onClick={() => toggle(p)}
                      aria-pressed={i >= 0}
                      className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs transition ${
                        i >= 0 ? "bg-sage text-paper" : "bg-sand/60 text-forest ring-1 ring-forest/15 hover:bg-forest/5"
                      }`}
                    >
                      {i >= 0 && <span className="grid h-4 w-4 place-items-center rounded-full bg-paper text-[10px] font-bold text-sage">{n(i + 1)}</span>}
                      {tp.priorities[p]}
                    </button>
                  );
                })}
              </div>
            </div>
            <button onClick={onGenerate} className="rounded-full bg-clay px-6 py-3.5 font-medium text-paper shadow-sm transition hover:brightness-95">
              {generated ? `↻ ${t.generate}` : `${t.generate} →`}
            </button>
          </aside>
        </div>
      </div>
    </section>
  );
}
