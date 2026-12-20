import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { IranMap } from "@/components/plants/IranMap";
import { formatNumber, isLang } from "@/i18n/locales";
import { getSite } from "@/i18n/site";
import { speciesInZone, zones } from "@/lib/data";

export async function generateMetadata({ params }: PageProps<"/[lang]/plants">): Promise<Metadata> {
  const { lang } = await params;
  return { title: isLang(lang) ? getSite(lang).plants.title : "Plants" };
}

export default async function PlantsPage({ params }: PageProps<"/[lang]/plants">) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  const t = getSite(lang).plants;

  return (
    <main>
      <section className="contour-bg bg-sand">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-5 py-16 md:grid-cols-2">
          <div>
            <h1 className="font-display text-4xl font-bold text-forest md:text-5xl">{t.title}</h1>
            <p className="mt-5 text-lg leading-relaxed text-ink/80">{t.intro}</p>
          </div>
          <figure>
            <IranMap lang={lang} className="w-full drop-shadow-sm" />
            <figcaption className="mt-2 text-center text-xs text-ink/60">{t.mapCaption}</figcaption>
          </figure>
        </div>
      </section>
      <section className="mx-auto max-w-6xl px-5 py-14">
        <Link
          href={`/${lang}/plants/all`}
          className="mb-6 flex items-center justify-between gap-4 rounded-2xl bg-forest p-6 text-sand shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
        >
          <span>
            <span className="font-display block text-xl font-semibold">{t.allTitle}</span>
            <span className="mt-1 block text-sm text-sand/80">{t.allCard}</span>
          </span>
          <span className="text-2xl text-ochre rtl:rotate-180">→</span>
        </Link>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {zones.map((z) => (
            <Link
              key={z.id}
              href={`/${lang}/plants/${z.id}`}
              className="group overflow-hidden rounded-2xl bg-paper shadow-sm ring-1 ring-forest/10 transition hover:-translate-y-0.5 hover:shadow-md"
            >
              <div className="h-2" style={{ backgroundColor: z.color }} />
              <div className="flex flex-col gap-3 p-6">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="font-display text-xl font-semibold text-forest">{z.name[lang]}</h2>
                </div>
                <p className="line-clamp-3 text-sm leading-relaxed text-ink/75">{z.desc[lang]}</p>
                <div className="mt-1 flex items-center justify-between text-sm">
                  <span className="text-ink/60">
                    {formatNumber(speciesInZone(z.id).length, lang)} {t.speciesCount} · {z.koppen.join(" ")}
                  </span>
                  <span className="text-clay transition group-hover:translate-x-1 rtl:rotate-180 rtl:group-hover:-translate-x-1">→</span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      </section>
    </main>
  );
}
