import { useTranslation } from "react-i18next";
import { ArrowUpRight, Mail, MapPin } from "lucide-react";
import photo2 from "../assets/photo2-640.webp";
import { useSiteSettings } from "../context/SiteSettingsContext";
import useSeo from "../hooks/useSeo";
import { Reveal, RevealGroup, RevealItem } from "../components/ui";
import SocialLinks from "../components/layout/SocialLinks";
import { PORTFOLIO_URL } from "../config/links";

const NAME = "AMOUZOU Kodjo";
const EMAIL = "phipsipy@gmail.com";
const SKILLS = ["ReactJS", "JavaScript", "NodeJS", "Express", "PostgreSQL", "UI/UX Design"];

export default function About() {
  const { t } = useTranslation();
  const { siteName } = useSiteSettings();

  useSeo({
    title: t("about.seoTitle"),
    description: t("about.seoDesc")
  });

  const values = [
    { title: t("about.value1Title"), text: t("about.value1Text") },
    { title: t("about.value2Title"), text: t("about.value2Text") },
    { title: t("about.value3Title"), text: t("about.value3Text") }
  ];

  return (
    <div className="mx-auto max-w-5xl py-8 sm:py-14">
      <Reveal className="text-center sm:text-left">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-teal-700 dark:text-teal-400">
          {t("about.eyebrow")}
        </p>
        <h1 className="mx-auto mt-2 max-w-3xl text-balance text-2xl font-semibold leading-[1.15] tracking-tight text-slate-900 sm:mx-0 sm:mt-3 sm:text-4xl md:text-5xl dark:text-white">
          {t("about.heading")}
        </h1>
        <p className="mx-auto mt-4 max-w-2xl text-sm leading-relaxed text-slate-600 sm:mx-0 sm:text-base dark:text-slate-400">
          {t("about.subtitle", { siteName })}
        </p>
      </Reveal>

      <section className="mt-8 grid gap-8 border-t border-slate-200 pt-8 sm:mt-12 sm:gap-10 sm:pt-10 dark:border-slate-800 lg:grid-cols-12 lg:items-start lg:gap-12">
        <Reveal className="lg:col-span-4" delay={60}>
          <div className="photo-orbit mx-auto aspect-square w-full max-w-[280px] sm:max-w-[320px] lg:mx-0">
            <div aria-hidden="true" className="photo-orbit-glow pointer-events-none absolute -inset-10 rounded-full" />
            <div aria-hidden="true" className="photo-orbit-sweep pointer-events-none absolute -inset-2.5 rounded-full" />
            <div aria-hidden="true" className="photo-orbit-sweep-reverse pointer-events-none absolute -inset-4 rounded-full" />
            <div aria-hidden="true" className="photo-orbit-dash pointer-events-none absolute -inset-6 rounded-full border-2 border-dashed border-teal-600/40 dark:border-teal-400/35" />
            <div aria-hidden="true" className="photo-orbit-satellite pointer-events-none absolute -inset-6">
              <span className="absolute left-1/2 top-0 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-teal-500 shadow-[0_0_14px_4px_rgba(20,184,166,0.45)] dark:bg-teal-300 dark:shadow-[0_0_16px_5px_rgba(94,234,212,0.35)]" />
              <span className="absolute bottom-0 left-1/2 h-1.5 w-1.5 -translate-x-1/2 translate-y-1/2 rounded-full bg-teal-600/70 dark:bg-teal-400/70" />
            </div>
            <div className="relative h-full w-full overflow-hidden rounded-full border-4 border-teal-600 bg-slate-100 shadow-lg shadow-teal-900/10 dark:border-teal-400 dark:bg-slate-900">
              <img
                src={photo2}
                alt={t("about.photoAlt", { name: NAME })}
                width="640"
                height="640"
                loading="eager"
                decoding="async"
                className="h-full w-full object-cover object-center"
              />
            </div>
          </div>
        </Reveal>

        <Reveal className="text-center sm:text-left lg:col-span-8" delay={120}>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
            {t("about.role")}
          </p>
          <h2 className="mt-3 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl dark:text-white">
            {NAME}
          </h2>
          <p className="mt-2 text-sm font-medium uppercase tracking-[0.12em] text-teal-700 dark:text-teal-400">
            {t("about.domain")}
          </p>
          <p className="mx-auto mt-5 max-w-prose text-sm leading-relaxed text-slate-600 sm:mx-0 sm:text-base dark:text-slate-400">
            {t("about.bio")}
          </p>
          <p className="mt-4 text-sm font-medium text-slate-900 dark:text-slate-200">
            {t("about.formation")}
          </p>

          <div className="mt-8">
            <p className="text-xs font-medium uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">
              {t("about.skillsLabel")}
            </p>
            <ul className="mt-3 flex flex-wrap justify-center gap-2 sm:justify-start">
              {SKILLS.map((skill) => (
                <li
                  key={skill}
                  className="rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-sm text-slate-700 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-300"
                >
                  {skill}
                </li>
              ))}
            </ul>
          </div>

          <dl className="mt-8 grid gap-5 border-t border-slate-200 pt-6 dark:border-slate-800 sm:grid-cols-2">
            <div>
              <dt className="flex items-center justify-center gap-2 text-xs font-medium uppercase tracking-[0.14em] text-slate-500 sm:justify-start dark:text-slate-400">
                <MapPin className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                {t("about.locationLabel")}
              </dt>
              <dd className="mt-2 text-sm text-slate-900 dark:text-slate-200">{t("about.locationValue")}</dd>
            </div>
            <div>
              <dt className="flex items-center justify-center gap-2 text-xs font-medium uppercase tracking-[0.14em] text-slate-500 sm:justify-start dark:text-slate-400">
                <Mail className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                {t("about.contactLabel")}
              </dt>
              <dd className="mt-2 text-sm">
                <a
                  href={`mailto:${EMAIL}`}
                  className="inline-flex min-h-11 items-center py-1 text-slate-900 underline decoration-slate-300 underline-offset-4 transition-colors hover:decoration-teal-600 dark:text-slate-200 dark:decoration-slate-600 dark:hover:decoration-teal-400"
                >
                  {EMAIL}
                </a>
              </dd>
            </div>
          </dl>

          <div className="mt-8">
            <p className="text-xs font-medium uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">
              {t("about.socialLabel")}
            </p>
            <SocialLinks tone="light" className="mt-3 justify-center sm:justify-start" />
          </div>
        </Reveal>
      </section>

      <section className="mt-16 border-t border-slate-200 pt-10 dark:border-slate-800 sm:mt-20">
        <Reveal className="text-center sm:text-left">
          <div className="mx-auto max-w-2xl sm:mx-0">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-teal-700 dark:text-teal-400">
              {t("about.missionTitle")}
            </p>
            <p className="mt-3 text-sm leading-relaxed text-slate-600 sm:text-base dark:text-slate-400">
              {t("about.missionText", { siteName })}
            </p>
          </div>
        </Reveal>

        <RevealGroup className="mt-10 grid gap-x-10 gap-y-8 sm:grid-cols-3" stagger={0.08}>
          {values.map((value, index) => (
            <RevealItem key={value.title}>
              <div className="border-t border-slate-200 pt-5 text-center sm:text-left dark:border-slate-800">
                <p className="text-xs font-medium tabular-nums tracking-[0.16em] text-teal-700 dark:text-teal-400">
                  {String(index + 1).padStart(2, "0")}
                </p>
                <h3 className="mt-3 text-base font-semibold tracking-tight text-slate-900 dark:text-slate-100">
                  {value.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                  {value.text}
                </p>
              </div>
            </RevealItem>
          ))}
        </RevealGroup>
      </section>

      <Reveal className="mt-16 sm:mt-20">
        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-6 dark:border-slate-800 dark:bg-slate-900/60 sm:p-8">
          <div className="flex flex-col gap-5 text-center sm:flex-row sm:items-end sm:justify-between sm:text-left">
            <div className="mx-auto max-w-xl sm:mx-0">
              <h2 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-100">
                {t("about.contactTitle")}
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                {t("about.contactText")}
              </p>
            </div>
            <div className="flex flex-col items-center gap-3 sm:flex-row sm:items-center">
              <a
                href={`mailto:${EMAIL}`}
                className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-teal-800 active:scale-[0.98]"
              >
                {t("about.contactCta")}
                <ArrowUpRight className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              </a>
              <a
                href={PORTFOLIO_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:border-teal-300 hover:text-teal-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-teal-700 dark:hover:text-teal-300"
              >
                {t("about.portfolioCta")}
                <ArrowUpRight className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              </a>
            </div>
          </div>
        </div>
      </Reveal>
    </div>
  );
}
