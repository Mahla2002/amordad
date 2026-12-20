import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SpeciesExplorer } from "@/components/plants/SpeciesExplorer";
import { isLang } from "@/i18n/locales";
import { getSite } from "@/i18n/site";
import { species } from "@/lib/data";

export async function generateMetadata({ params }: PageProps<"/[lang]/plants/all">): Promise<Metadata> {
  const { lang } = await params;
  return { title: isLang(lang) ? getSite(lang).plants.allTitle : "All plants" };
}

export default async function AllPlantsPage({ params }: PageProps<"/[lang]/plants/all">) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  const t = getSite(lang).plants;
  const list = [...species].sort((a, b) => a.names[lang].localeCompare(b.names[lang], lang));
  return (
    <main>
      <section className="contour-bg bg-sand">
        <div className="mx-auto max-w-6xl px-5 pb-10 pt-8">
          <Link href={`/${lang}/plants`} className="text-sm text-forest/70 hover:text-forest">
            <span className="inline-block rtl:rotate-180">←</span> {t.back}
          </Link>
          <h1 className="font-display mt-6 text-4xl font-bold text-forest">{t.allTitle}</h1>
          <p className="mt-4 max-w-3xl text-lg leading-relaxed text-ink/80">{t.allIntro}</p>
        </div>
      </section>
      <section className="mx-auto max-w-6xl px-5 py-12">
        <SpeciesExplorer species={list} lang={lang} accent="#d9a25a" filters />
      </section>
    </main>
  );
}
