import type { Metadata } from "next";
import { notFound } from "next/navigation";
import MyCity from "@/components/mycity/MyCity";
import { getCity } from "@/i18n/city";
import { isLang } from "@/i18n/locales";

export async function generateMetadata({
  params,
}: PageProps<"/[lang]/my-city">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLang(lang)) return {};
  return { title: getCity(lang).title, description: getCity(lang).intro };
}

export default async function MyCityPage({
  params,
}: PageProps<"/[lang]/my-city">) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  return <MyCity lang={lang} />;
}
