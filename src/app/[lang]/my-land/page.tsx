import type { Metadata } from "next";
import { notFound } from "next/navigation";
import MyLand from "@/components/myland/MyLand";
import { isLang } from "@/i18n/locales";
import { getMyLand } from "@/i18n/myland";

export async function generateMetadata({ params }: PageProps<"/[lang]/my-land">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLang(lang)) return {};
  return { title: getMyLand(lang).title };
}

export default async function MyLandPage({ params }: PageProps<"/[lang]/my-land">) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  return <MyLand lang={lang} />;
}
