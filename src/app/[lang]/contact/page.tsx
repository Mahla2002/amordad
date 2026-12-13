import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LeafMark } from "@/components/site/Logo";
import { isLang } from "@/i18n/locales";
import { getSite } from "@/i18n/site";

export async function generateMetadata({ params }: PageProps<"/[lang]/contact">): Promise<Metadata> {
  const { lang } = await params;
  return { title: isLang(lang) ? getSite(lang).contact.title : "Contact" };
}

export default async function ContactPage({ params }: PageProps<"/[lang]/contact">) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  const t = getSite(lang).contact;
  const channels = [
    { label: t.email, icon: "M3 6h18v12H3z M3 6l9 7 9-7" },
    { label: t.phone, icon: "M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2Z" },
    { label: t.address, icon: "M12 21s-6-5.3-6-10a6 6 0 1 1 12 0c0 4.7-6 10-6 10Z" },
    { label: t.social, icon: "M8 12a4 4 0 1 0 8 0 4 4 0 0 0-8 0Z M4 4h16v16H4z" },
  ];
  return (
    <main className="contour-bg bg-sand">
      <div className="mx-auto grid max-w-6xl gap-12 px-5 py-20 lg:grid-cols-2">
        <div className="flex flex-col gap-6">
          <LeafMark className="h-14 w-14 text-forest" />
          <h1 className="font-display text-4xl font-bold text-forest md:text-5xl">{t.title}</h1>
          <p className="text-lg leading-relaxed text-ink/85">{t.message}</p>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2">
            {channels.map((c) => (
              <li key={c.label} className="flex items-center gap-3 rounded-xl bg-paper p-4 ring-1 ring-forest/10">
                <svg viewBox="0 0 24 24" className="h-6 w-6 shrink-0 text-sage" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round">
                  <path d={c.icon} />
                </svg>
                <div>
                  <div className="text-xs text-ink/60">{c.label}</div>
                  <div className="text-sm text-ink/50">{t.placeholder}</div>
                </div>
              </li>
            ))}
          </ul>
        </div>
        <form className="flex flex-col gap-4 rounded-2xl bg-paper p-7 shadow-sm ring-1 ring-forest/10">
          <h2 className="font-display text-xl font-semibold text-forest">{t.formTitle}</h2>
          <Field label={t.formName} />
          <Field label={t.formEmail} type="email" />
          <label className="flex flex-col gap-1.5 text-sm">
            <span className="text-ink/70">{t.formMessage}</span>
            <textarea rows={5} disabled className="rounded-xl border border-forest/15 bg-sand/40 p-3" />
          </label>
          <button type="button" disabled className="rounded-full bg-forest/60 px-6 py-3 text-sand">
            {t.formSend}
          </button>
          <p className="text-xs text-ink/55">{t.formNote}</p>
        </form>
      </div>
    </main>
  );
}

function Field({ label, type = "text" }: { label: string; type?: string }) {
  return (
    <label className="flex flex-col gap-1.5 text-sm">
      <span className="text-ink/70">{label}</span>
      <input type={type} disabled className="rounded-xl border border-forest/15 bg-sand/40 p-3" />
    </label>
  );
}
