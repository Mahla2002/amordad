import type { Metadata } from "next";
import { Montserrat, Vazirmatn } from "next/font/google";
import { notFound } from "next/navigation";
import { SiteFooter, SiteHeader } from "@/components/site/Chrome";
import { dirOf, isLang, LANGS } from "@/i18n/locales";
import "../globals.css";

const vazirmatn = Vazirmatn({ variable: "--font-vazirmatn", subsets: ["arabic", "latin"] });
const montserrat = Montserrat({ variable: "--font-montserrat", subsets: ["latin"], weight: ["500", "600", "700"] });

export async function generateStaticParams() {
  return LANGS.map((lang) => ({ lang }));
}

export async function generateMetadata({ params }: LayoutProps<"/[lang]">): Promise<Metadata> {
  const { lang } = await params;
  return lang === "fa"
    ? { title: { default: "امرداد", template: "%s · امرداد" }, description: "فضاهای سبز تاب‌آور با گیاهان بومی ایران" }
    : { title: { default: "Amordad", template: "%s · Amordad" }, description: "Climate-resilient green spaces with Iran's native plants" };
}

export default async function LangLayout({ children, params }: LayoutProps<"/[lang]">) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  return (
    <html lang={lang} dir={dirOf(lang)} className={`${vazirmatn.variable} ${montserrat.variable} antialiased`}>
      <body className="flex min-h-screen flex-col">
        <SiteHeader lang={lang} />
        <div className="flex-1">{children}</div>
        <SiteFooter lang={lang} />
      </body>
    </html>
  );
}
