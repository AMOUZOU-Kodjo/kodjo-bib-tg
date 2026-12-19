import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArrowUpRight, ChevronRight, Clock3, Cookie, Mail } from "lucide-react";
import { useSiteSettings } from "../../context/SiteSettingsContext";
import useSeo from "../../hooks/useSeo";
import { PageBackLink } from "../ui";

function renderText(value, siteName) {
  const text = String(value).replaceAll("{{siteName}}", `**${siteName}**`);
  const parts = text.split(/(\*\*[^*]+\*\*|\[[^\]]+\])/g).filter(Boolean);
  return parts.map((part, index) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong key={index} className="font-semibold text-slate-900 dark:text-slate-100">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("[") && part.endsWith("]")) {
      return (
        <span
          key={index}
          className="rounded bg-slate-100 px-1 py-0.5 text-[0.95em] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-200"
        >
          {part}
        </span>
      );
    }
    return <span key={index}>{part}</span>;
  });
}

function SectionBlock({ block, siteName }) {
  if (block.p) {
    return <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300 sm:text-[0.95rem]">{renderText(block.p, siteName)}</p>;
  }
  if (block.ul) {
    return (
      <ul className="space-y-2">
        {block.ul.map((item, index) => (
          <li
            key={index}
            className="relative pl-4 text-sm leading-relaxed text-slate-600 before:absolute before:left-0 before:top-[0.6em] before:h-1 before:w-1 before:rounded-full before:bg-slate-400 dark:text-slate-300 dark:before:bg-slate-500 sm:text-[0.95rem]"
          >
            {renderText(item, siteName)}
          </li>
        ))}
      </ul>
    );
  }
  return null;
}

export default function LegalLayout({ title, subtitle, description, lastUpdated, updatedIso, sections = [], showCookieSettings = false }) {
  const { t } = useTranslation();
  const { siteName, contactEmail } = useSiteSettings();
  const [active, setActive] = useState(sections[0]?.id || "");

  useSeo({ title, description: description || subtitle });

  const ids = sections.map((section) => section.id).join(",");
  const hasPlaceholders = sections.some((section) =>
    section.body?.some((block) => {
      const texts = [block.p, ...(block.ul || [])].filter(Boolean);
      return texts.some((text) => /\[[^\]]+\]/.test(String(text)));
    })
  );

  useEffect(() => {
    if (!ids || typeof IntersectionObserver === "undefined") return;
    const visible = new Set();
    const elements = ids.split(",").map((id) => document.getElementById(id)).filter(Boolean);
    if (!elements.length) return;

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) visible.add(entry.target.id);
          else visible.delete(entry.target.id);
        });
        const current = ids.split(",").find((id) => visible.has(id));
        if (current) setActive(current);
      },
      { rootMargin: "-120px 0px -55% 0px", threshold: 0 }
    );

    elements.forEach((element) => observer.observe(element));
    return () => observer.disconnect();
  }, [ids]);

  return (
    <div className="mx-auto max-w-5xl py-8 sm:py-14">
      <PageBackLink to="/" className="mb-3 sm:hidden" />
      <nav aria-label={t("legal.breadcrumb")} className="hidden flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 sm:flex sm:text-sm">
        <Link to="/" className="inline-flex min-h-11 items-center py-1 transition-colors hover:text-slate-900 dark:hover:text-slate-200">{t("legal.home")}</Link>
        <ChevronRight className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
        <span className="text-slate-900 dark:text-slate-200">{title}</span>
      </nav>

      <header className="mt-4 max-w-3xl sm:mt-6">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-teal-700 dark:text-teal-400">{t("legal.eyebrow")}</p>
        <h1 className="mt-2 text-balance text-2xl font-semibold leading-[1.15] tracking-tight text-slate-900 sm:mt-3 sm:text-4xl dark:text-white">{title}</h1>
        {subtitle && <p className="mt-2 max-w-prose text-sm leading-relaxed text-slate-600 dark:text-slate-400 sm:mt-3 sm:text-base">{subtitle}</p>}
        <p className="mt-4 inline-flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 sm:mt-5">
          <Clock3 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
          {t("legal.updatedAt")} <time dateTime={updatedIso}>{lastUpdated}</time>
        </p>
      </header>

      <details className="mb-5 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900/60 lg:hidden">
        <summary className="cursor-pointer text-xs font-semibold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">{t("legal.toc")}</summary>
        <ul className="mt-3 flex flex-wrap gap-2">
          {sections.map((section) => (
            <li key={section.id}>
              <a
                href={`#${section.id}`}
                className="inline-flex min-h-11 items-center rounded-lg bg-slate-100 px-3 py-2 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                {section.title}
              </a>
            </li>
          ))}
        </ul>
      </details>

      <div className="mt-6 grid gap-8 sm:mt-10 sm:gap-10 lg:grid-cols-12 lg:gap-12">
        <aside className="hidden lg:col-span-3 lg:block">
          <nav aria-label={t("legal.toc")} className="lg:sticky lg:top-32">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">{t("legal.toc")}</p>
            <ul className="mt-3 border-l border-slate-200 dark:border-slate-800">
              {sections.map((section) => (
                <li key={section.id}>
                  <a
                    href={`#${section.id}`}
                    aria-current={active === section.id ? "location" : undefined}
                    className={`-ml-px flex min-h-11 items-center border-l-2 py-2.5 pl-3 text-sm leading-snug transition-colors ${
                      active === section.id
                        ? "border-teal-700 font-medium text-slate-900 dark:border-teal-400 dark:text-white"
                        : "border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-800 dark:text-slate-400 dark:hover:border-slate-600 dark:hover:text-slate-200"
                    }`}
                  >
                    {section.title}
                  </a>
                </li>
              ))}
            </ul>
            {hasPlaceholders && (
              <p className="mt-6 rounded-xl border border-slate-200 p-4 text-xs leading-relaxed text-slate-500 dark:border-slate-800 dark:text-slate-400">
                {t("legal.placeholderHint")}
              </p>
            )}
          </nav>
        </aside>

        <div className="min-w-0 lg:col-span-9">
          <article className="max-w-3xl space-y-8 sm:space-y-10">
            {sections.map((section) => (
              <section
                key={section.id}
                id={section.id}
                className="scroll-mt-32 border-t border-slate-200 pt-6 first:border-t-0 first:pt-0 sm:pt-8 dark:border-slate-800"
              >
                <h2 className="text-lg font-semibold tracking-tight text-slate-900 sm:text-xl dark:text-white">{section.title}</h2>
                <div className="mt-3 space-y-3">
                  {section.body.map((block, index) => (
                    <SectionBlock key={index} block={block} siteName={siteName} />
                  ))}
                </div>
              </section>
            ))}
          </article>

          <div className="mt-10 max-w-3xl rounded-2xl border border-slate-200 bg-slate-50 p-5 dark:border-slate-800 dark:bg-slate-900/60 sm:mt-12 sm:p-8">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">{t("legal.contactTitle")}</h2>
            <p className="mt-2 max-w-prose text-sm leading-relaxed text-slate-600 dark:text-slate-400">{t("legal.contactText")}</p>
            <div className="mt-5 flex flex-wrap items-center gap-3">
              {contactEmail ? (
                <a
                  href={`mailto:${contactEmail}`}
                  className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-teal-800 active:scale-[0.98]"
                >
                  <Mail className="h-4 w-4" strokeWidth={1.75} />
                  {t("legal.contactCta")}
                </a>
              ) : (
                <Link
                  to="/contact"
                  className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-teal-800 active:scale-[0.98]"
                >
                  {t("legal.contactFallback")}
                  <ArrowUpRight className="h-4 w-4" strokeWidth={1.75} />
                </Link>
              )}
              {showCookieSettings && (
                <button
                  type="button"
                  onClick={() => window.dispatchEvent(new Event("open-cookie-consent"))}
                  className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <Cookie className="h-4 w-4" strokeWidth={1.75} />
                  {t("footer.cookies")}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
