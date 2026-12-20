import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { IranMap } from "@/components/plants/IranMap";
import { SpeciesExplorer } from "@/components/plants/SpeciesExplorer";
import { formatNumber, isLang } from "@/i18n/locales";
import { getSite } from "@/i18n/site";
import { soilById, speciesInZone, zoneById, zones } from "@/lib/data";
import type { ZoneId } from "@/lib/types";

export async function generateStaticParams() {
  return zones.map((z) => ({ zone: z.id }));
}

export async function generateMetadata({ params }: PageProps<"/[lang]/plants/[zone]">): Promise<Metadata> {
  const { lang, zone } = await params;
  const z = zoneById.get(zone as ZoneId);
  return { title: z && isLang(lang) ? z.name[lang] : "Zone" };
}

export default async function ZonePage({ params }: PageProps<"/[lang]/plants/[zone]">) {
  const { lang, zone } = await params;
  const z = zoneById.get(zone as ZoneId);
  if (!isLang(lang) || !z) notFound();
  const t = getSite(lang).plants;
  const n = (x: number) => formatNumber(x, lang);
  const range = ([a, b]: [number, number], unit: string) => `${n(a)} – ${n(b)} ${unit}`;
  const list = speciesInZone(z.id);

  return (
    <main>
      <section className="contour-bg bg-sand">
        <div className="mx-auto max-w-6xl px-5 pb-12 pt-8">
          <Link href={`/${lang}/plants`} className="text-sm text-forest/70 hover:text-forest">
            <span className="inline-block rtl:rotate-180">←</span> {t.back}
          </Link>
          <div className="mt-6 grid items-start gap-10 md:grid-cols-[1.4fr_1fr]">
            <div>
              <div className="h-1.5 w-16 rounded-full" style={{ backgroundColor: z.color }} />
              <h1 className="font-display mt-4 text-4xl font-bold text-forest">{z.name[lang]}</h1>
              <p className="mt-1 text-sm text-ink/60">
                {t.phyto}: {z.phyto[lang]}
              </p>
              <p className="mt-5 text-lg leading-relaxed text-ink/85">{z.desc[lang]}</p>
              <dl className="mt-6 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
                <Fact label={t.koppen} value={z.koppen.join(" · ")} />
                <Fact label={t.rainfall} value={range(z.rainfall, "mm")} />
                <Fact label={t.summer} value={range(z.summerHigh, "°C")} />
                <Fact label={t.winter} value={range(z.winterLow, "°C")} />
              </dl>
              <div className="mt-5 rounded-xl border-s-4 border-clay bg-paper/80 p-4 text-sm leading-relaxed">
                <strong className="text-clay">{t.caution}: </strong>
                {z.caution[lang]}
              </div>
              <div className="mt-5 flex flex-wrap items-center gap-2 text-sm">
                <span className="text-ink/60">{t.soils}:</span>
                {z.soils.map((id) => (
                  <Link
                    key={id}
                    href={`/${lang}/soils#${id}`}
                    className="rounded-full bg-paper px-3 py-1 text-forest ring-1 ring-forest/15 hover:bg-forest/10"
                  >
                    {soilById.get(id)?.wrb}
                  </Link>
                ))}
              </div>
            </div>
            <figure>
              <IranMap lang={lang} highlight={z.id} className="w-full" />
              <figcaption className="mt-2 text-center text-xs text-ink/60">
                {t.cities}: {z.cities.map((c) => c.name[lang]).join(lang === "fa" ? "، " : ", ")}
              </figcaption>
            </figure>
          </div>
        </div>
      </section>
      <section className="mx-auto max-w-6xl px-5 py-12">
        <SpeciesExplorer species={list} lang={lang} accent={z.color} zone={z.id} />
      </section>
    </main>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-paper/80 p-3">
      <dt className="text-xs text-ink/60">{label}</dt>
      <dd className="mt-0.5 font-medium">{value}</dd>
    </div>
  );
}
