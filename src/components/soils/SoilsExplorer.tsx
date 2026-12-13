"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { type Lang } from "@/i18n/locales";
import { getSite } from "@/i18n/site";
import { irrigationMethods, soils, speciesById } from "@/lib/data";

export function SoilsExplorer({ lang }: { lang: Lang }) {
  const t = getSite(lang).soils;
  const [active, setActive] = useState(soils[0].id);

  useEffect(() => {
    const fromHash = () => {
      const id = window.location.hash.slice(1);
      if (soils.some((s) => s.id === id)) setActive(id);
    };
    fromHash();
    window.addEventListener("hashchange", fromHash);
    return () => window.removeEventListener("hashchange", fromHash);
  }, []);

  const s = soils.find((x) => x.id === active) ?? soils[0];
  const select = (id: string) => {
    setActive(id);
    history.replaceState(null, "", `#${id}`);
  };

  return (
    <div className="grid gap-8 lg:grid-cols-[300px_1fr]">
      <nav className="flex gap-2 overflow-x-auto pb-2 lg:flex-col lg:overflow-visible">
        {soils.map((x) => (
          <button
            key={x.id}
            id={x.id}
            onClick={() => select(x.id)}
            className={`flex shrink-0 items-center gap-3 rounded-xl px-4 py-3 text-start transition ${
              x.id === active ? "bg-forest text-sand shadow-sm" : "bg-paper text-forest ring-1 ring-forest/10 hover:bg-forest/5"
            }`}
          >
            <span className="h-6 w-6 shrink-0 rounded-md ring-1 ring-black/10" style={{ backgroundColor: x.color }} />
            <span>
              <span className="block font-medium">{x.wrb}</span>
              <span className={`block text-xs ${x.id === active ? "text-sand/70" : "text-ink/55"}`}>{x.usda}</span>
            </span>
          </button>
        ))}
      </nav>

      <article key={s.id} className="overflow-hidden rounded-2xl bg-paper shadow-sm ring-1 ring-forest/10">
        <div className="flex items-end gap-5 p-7" style={{ background: `linear-gradient(135deg, ${s.color}55, transparent 70%)` }}>
          <SoilProfile color={s.color} />
          <div>
            <h2 className="font-display text-3xl font-bold text-forest">{s.name[lang]}</h2>
            <p className="mt-1 text-sm text-ink/65">
              WRB: {s.wrb} · {t.usda}: {s.usda}
            </p>
          </div>
        </div>
        <div className="grid gap-6 p-7 pt-2 text-[15px] leading-relaxed md:grid-cols-2">
          <Block title={t.where}>{s.where[lang]}</Block>
          <Block title={t.traits}>{s.traits[lang]}</Block>
          <Block title={t.vegetation}>{s.vegetation[lang]}</Block>
          <Block title={t.caution} tone="clay">
            {s.caution[lang]}
          </Block>
          <div className="md:col-span-2">
            <h3 className="mb-3 font-semibold text-forest">{t.plants}</h3>
            <div className="flex flex-wrap gap-2">
              {s.plants.map((id) => {
                const sp = speciesById.get(id);
                if (!sp) return null;
                return (
                  <Link
                    key={id}
                    href={`/${lang}/plants/${sp.zones[0]}`}
                    className="rounded-full bg-sand px-3 py-1.5 text-sm text-forest hover:bg-forest/10"
                  >
                    {sp.names[lang]}
                  </Link>
                );
              })}
            </div>
          </div>
          <div className="md:col-span-2">
            <h3 className="mb-3 font-semibold text-forest">{t.irrigation}</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              {s.irrigation.map((m) => (
                <div key={m} className="rounded-xl bg-sand/70 p-4 text-sm">
                  <div className="font-medium text-forest">{irrigationMethods[m].name[lang]}</div>
                  <p className="mt-1 text-ink/75">{irrigationMethods[m].text[lang]}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </article>
    </div>
  );
}

function Block({ title, children, tone }: { title: string; children: React.ReactNode; tone?: "clay" }) {
  return (
    <section>
      <h3 className={`mb-1.5 font-semibold ${tone === "clay" ? "text-clay" : "text-forest"}`}>{title}</h3>
      <p className="text-ink/85">{children}</p>
    </section>
  );
}

/** A stylised soil profile: darker topsoil over the soil's characteristic colour. */
function SoilProfile({ color }: { color: string }) {
  return (
    <svg viewBox="0 0 60 90" className="h-24 w-16 shrink-0 rounded-lg shadow-sm">
      <rect width="60" height="90" fill={color} />
      <rect width="60" height="16" fill="#3b2d1f" opacity="0.55" />
      <path d="M0 16 Q15 20 30 16 T60 16" fill="none" stroke="#000" strokeOpacity="0.15" />
      <path d="M0 52 Q15 48 30 53 T60 51" fill="none" stroke="#000" strokeOpacity="0.12" />
      {[...Array(9)].map((_, i) => (
        <circle key={i} cx={(i * 23) % 56 + 3} cy={60 + ((i * 17) % 26)} r={1.5 + (i % 3)} fill="#000" opacity="0.12" />
      ))}
      <path d="M30 0 V10 M30 6 L24 12 M30 8 L36 14" stroke="#1e4a2f" strokeWidth="1.5" />
    </svg>
  );
}
