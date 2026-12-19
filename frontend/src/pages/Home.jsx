import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  ArrowRight,
  BadgeCheck,
  BookOpen,
  FileSearch,
  Layers,
  Search,
  ShoppingBag,
  Sparkles,
  Upload,
  UserPlus,
} from "lucide-react";
import heroLibrary768 from "../assets/hero-library-768.webp";
import heroLibrary1280 from "../assets/hero-library-1280.webp";
import heroLibrary1920 from "../assets/hero-library-1920.webp";
import hero640 from "../assets/hero-640.webp";
import hero960 from "../assets/hero-960.webp";
import hero1280 from "../assets/hero-1280.webp";
import { prefetchHandlers } from "../utils/prefetch";
import { getDocuments, getDocumentStats, getRecommendedDocuments } from "../api/documents";
import { DocumentCard } from "../components/documents/DocumentCard";
import { useAuth } from "../context/AuthContext";
import { useSiteSettings } from "../context/SiteSettingsContext";
import { useLiveVersion } from "../context/LiveUpdatesContext";
import InstallBanner from "../components/layout/InstallBanner";
import useSeo from "../hooks/useSeo";
import useCategories from "../hooks/useCategories";
import { SALES_ENABLED } from "../config/features";
import { formatCategoryName } from "../utils/document";
import { Deferred, Reveal, RevealGroup, RevealItem } from "../components/ui";

function SectionHeading({ eyebrow, title, description, action }) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="max-w-2xl">
        {eyebrow ? (
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-teal-700 dark:text-teal-400">
            {eyebrow}
          </p>
        ) : null}
        <h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100 sm:text-3xl">
          {title}
        </h2>
        {description ? (
          <p className="mt-2 text-[15px] leading-relaxed text-slate-600 dark:text-slate-400">
            {description}
          </p>
        ) : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

const Skeleton = ({ className = "" }) => (
  <div className={`animate-pulse rounded-lg bg-slate-200/80 dark:bg-slate-800 ${className}`} />
);

export default function Home() {
  const [query, setQuery] = useState("");
  const [recentDocs, setRecentDocs] = useState([]);
  const [recommendedDocs, setRecommendedDocs] = useState([]);
  const [recentLoading, setRecentLoading] = useState(true);
  const [recommendedLoading, setRecommendedLoading] = useState(true);
  const [stats, setStats] = useState(null);
  const [statsLoading, setStatsLoading] = useState(true);
  const navigate = useNavigate();
  const { user } = useAuth();
  const siteSettings = useSiteSettings();
  const { allowRegistrations = true } = siteSettings || {};
  const { documentsVersion } = useLiveVersion();
  const { t } = useTranslation();
  const { categories: topCategories, loading: categoriesLoading } = useCategories();
  const welcomeBonus = Number(siteSettings?.welcomeBonusCredits ?? siteSettings?.creditsInitiaux ?? 0);

  useSeo({
    title: t("home.seoTitle"),
    description: t("home.seoDesc"),
    url: `${window.location.origin}/`
  });

  useEffect(() => {
    let active = true;
    setRecentLoading(true);
    getDocuments({ sort: "recent", limit: 8 })
      .then((res) => {
        if (active) setRecentDocs(res.data?.documents || []);
      })
      .catch(() => {
        if (active) setRecentDocs([]);
      })
      .finally(() => {
        if (active) setRecentLoading(false);
      });
    return () => {
      active = false;
    };
  }, [documentsVersion]);

  useEffect(() => {
    let active = true;
    setRecommendedLoading(true);
    getRecommendedDocuments({ limit: 8 })
      .then((res) => {
        if (active) setRecommendedDocs(res.data?.documents || []);
      })
      .catch(() => {
        if (active) setRecommendedDocs([]);
      })
      .finally(() => {
        if (active) setRecommendedLoading(false);
      });
    return () => {
      active = false;
    };
  }, [documentsVersion, user?.id]);

  useEffect(() => {
    let active = true;
    setStatsLoading(true);
    getDocumentStats()
      .then((res) => {
        if (active) setStats(res.data || null);
      })
      .catch(() => {
        if (active) setStats(null);
      })
      .finally(() => {
        if (active) setStatsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [documentsVersion]);

  const formatStat = (value) => {
    if (statsLoading) return "…";
    if (typeof value !== "number") return "—";
    return value.toLocaleString("fr-FR");
  };

  const submitSearch = (e) => {
    e.preventDefault();
    const trimmed = query.trim();
    navigate(trimmed ? `/documents?q=${encodeURIComponent(trimmed)}` : "/documents");
  };

  const primaryCta = user
    ? { to: "/upload", label: t("home.ctaDeposit"), icon: Upload }
    : allowRegistrations
      ? {
          to: "/register",
          label: welcomeBonus > 0 ? t("home.ctaCreateBonus", { credits: welcomeBonus }) : t("home.ctaCreate"),
          icon: UserPlus
        }
      : { to: "/documents", label: t("home.ctaExplore"), icon: BookOpen };


  const benefitItems = [
    {
      icon: FileSearch,
      title: t("home.benefitFindTitle"),
      desc: t("home.benefitFindDesc")
    },
    {
      icon: BadgeCheck,
      title: t("home.benefitShareTitle"),
      desc: t("home.benefitShareDesc")
    },
    ...(SALES_ENABLED
      ? [
          {
            icon: ShoppingBag,
            title: t("home.benefitSellTitle"),
            desc: t("home.benefitSellDesc")
          }
        ]
      : [
          {
            icon: Sparkles,
            title: t("home.benefitQualityTitle"),
            desc: t("home.benefitQualityDesc")
          }
        ])
  ];

  const steps = [
    { number: "01", title: t("home.step1Title"), desc: t("home.step1Desc") },
    { number: "02", title: t("home.step2Title"), desc: t("home.step2Desc") },
    { number: "03", title: t("home.step3Title"), desc: t("home.step3Desc") }
  ];

  const PrimaryIcon = primaryCta.icon;
  const hasRecommendations = recommendedDocs.length > 0;
  const feedIsPersonalized = Boolean(user) && hasRecommendations;
  const feedLoading = user
    ? (recommendedLoading || (!hasRecommendations && recentLoading))
    : recentLoading;
  const feedDocs = feedIsPersonalized ? recommendedDocs : recentDocs;

  const catalogLink = useMemo(
    () => (
      <Link
        to="/documents"
        className="group inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-teal-700 hover:text-teal-800 dark:text-teal-400 dark:hover:text-teal-300"
      >
        {t("home.viewCatalog")}
        <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" />
      </Link>
    ),
    [t]
  );

  return (
    <div className="pb-12 sm:pb-16">
      {/* Hero */}
      <section className="full-bleed mt-3 sm:mt-4">
        <div className="relative isolate overflow-hidden bg-slate-900">
          <div className="absolute inset-0">
            <img
              src={heroLibrary1280}
              srcSet={`${heroLibrary768} 768w, ${heroLibrary1280} 1280w, ${heroLibrary1920} 1920w`}
              sizes="100vw"
              alt={t("home.heroAlt")}
              width={1920}
              height={1282}
              decoding="async"
              fetchPriority="high"
              className="h-full w-full object-cover object-[center_35%] saturate-[0.9] brightness-[0.82]"
            />
            <div className="absolute inset-0 bg-slate-950/15 lg:bg-slate-950/10" />

            {/* Diagonal cut: second image on desktop (50/50 split) */}
            <div
              className="absolute inset-y-0 right-0 hidden lg:block lg:w-1/2"
              style={{ clipPath: "polygon(14% 0, 100% 0, 100% 100%, 0% 100%)" }}
            >
              <img
                src={hero960}
                srcSet={`${hero640} 640w, ${hero960} 960w, ${hero1280} 1280w`}
                sizes="50vw"
                alt=""
                aria-hidden="true"
                width={1600}
                height={1067}
                loading="lazy"
                decoding="async"
                className="h-full w-full object-cover object-center saturate-[0.75] brightness-[0.72]"
              />
              <div className="absolute inset-0 bg-gradient-to-l from-slate-950/20 to-transparent" />
            </div>
            {/* Cut lines (>= 3mm wide) */}
            <svg
              className="pointer-events-none absolute inset-0 hidden h-full w-full lg:block"
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              {/* Main diagonal cut */}
              <line x1="57" y1="0" x2="50" y2="100" stroke="rgba(255,255,255,0.92)" strokeWidth="3mm" vectorEffect="non-scaling-stroke" />
              {/* Big "B" centered on the middle, from top to bottom */}
              <g stroke="rgba(255,255,255,0.92)" strokeWidth="3mm" vectorEffect="non-scaling-stroke" fill="none" strokeLinejoin="miter" strokeLinecap="square">
                <polyline points="41,4 41,96 53,96 59,86 59,60 53,50 41,50" />
                <polyline points="41,4 51,4 57,14 57,38 51,50" />
              </g>
            </svg>

            {/* Stats overlay on the right image (no background) */}
            <div className="pointer-events-none absolute inset-y-0 right-0 z-10 hidden w-1/2 items-end justify-end p-8 lg:flex xl:p-10">
              <div className="pointer-events-auto text-right text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.65)]">
                <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-white/80">Archivia en chiffres</p>
                <div className="mt-4 space-y-4">
                  <div>
                    <p className="text-3xl font-semibold leading-none tracking-tight">{formatStat(stats?.total ?? stats?.public)}</p>
                    <p className="mt-1 text-sm text-white/85">{t("home.statsDocuments")}</p>
                  </div>
                  <div>
                    <p className="text-3xl font-semibold leading-none tracking-tight">{formatStat(stats?.categories)}</p>
                    <p className="mt-1 text-sm text-white/85">{t("home.statsCategories")}</p>
                  </div>
                  <div>
                    <p className="text-3xl font-semibold leading-none tracking-tight">{formatStat(stats?.members)}</p>
                    <p className="mt-1 text-sm text-white/85">{t("home.statsMembers")}</p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Overlays: clean editorial contrast for readable content */}
          <div className="absolute inset-0 bg-gradient-to-r from-slate-950/88 via-slate-950/62 to-slate-950/10 lg:via-slate-950/45 lg:to-transparent" />
          <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-slate-950/40 to-transparent" />

          <div className="relative mx-auto flex min-h-[240px] max-w-7xl items-end px-4 py-8 sm:min-h-[280px] sm:px-6 sm:py-10 lg:min-h-[320px] lg:px-8 lg:py-10">
            <RevealGroup className="w-full max-w-2xl" stagger={0.07}>
              <RevealItem>
                <p className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.22em] text-teal-200/95">
                  <span className="h-px w-6 bg-teal-300/80" />
                  {t("home.eyebrow")}
                </p>
              </RevealItem>
              <RevealItem>
                <h1 className="mt-4 max-w-3xl text-balance text-3xl font-semibold tracking-tight text-white sm:text-4xl lg:text-[2.85rem] lg:leading-[1.1]">
                  {t("home.heroTitle")}{" "}
                  <span className="text-teal-300">{t("home.heroAccent")}</span>
                </h1>
              </RevealItem>
              <RevealItem>
                <p className="mt-3 max-w-xl text-pretty text-sm leading-relaxed text-slate-200/90 sm:text-base">
                  {t("home.heroDesc")}
                </p>
              </RevealItem>

              <RevealItem className="mt-6">
                <form onSubmit={submitSearch} role="search" className="max-w-xl">
                  <label htmlFor="home-search" className="sr-only">
                    {t("home.searchAria")}
                  </label>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <div className="relative min-w-0 flex-1">
                      <Search className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
                      <input
                        id="home-search"
                        type="search"
                        enterKeyHint="search"
                        spellCheck={false}
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        placeholder={t("home.searchPlaceholder")}
                        className="h-11 w-full rounded-lg border border-white/20 bg-white/96 py-2.5 pl-11 pr-4 text-base text-slate-900 shadow-sm outline-none transition placeholder:text-slate-400 hover:bg-white focus:border-teal-400 focus:ring-4 focus:ring-teal-400/20"
                      />
                    </div>
                    <button
                      type="submit"
                      className="inline-flex h-11 shrink-0 items-center justify-center rounded-lg bg-teal-600 px-5 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-900"
                    >
                      {t("home.searchBtn")}
                    </button>
                  </div>
                </form>
              </RevealItem>

              <RevealItem className="mt-4">
                <Link
                  to={primaryCta.to}
                  className="inline-flex items-center gap-2 text-sm font-semibold text-white/95 transition hover:text-teal-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-900"
                >
                  <PrimaryIcon className="h-4 w-4" />
                  <span className="underline decoration-white/30 underline-offset-4 hover:decoration-teal-200/70">{primaryCta.label}</span>
                </Link>
              </RevealItem>
            </RevealGroup>
          </div>
        </div>
      </section>

      {/* Valeur / bénéfices + fonctionnement */}
      <section className="py-14 sm:py-16">
        <Reveal>
          <SectionHeading
            eyebrow={t("home.valueEyebrow")}
            title={t("home.valueTitle")}
            description={t("home.valueDesc")}
          />
        </Reveal>

        <RevealGroup className={`mt-10 grid gap-x-8 gap-y-10 ${SALES_ENABLED ? "md:grid-cols-3" : "md:grid-cols-3"}`} stagger={0.08}>
          {benefitItems.map(({ icon: Icon, title, desc }) => (
            <RevealItem key={title}>
              <article className="h-full">
                <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-700 ring-1 ring-teal-100 dark:bg-teal-950/40 dark:text-teal-300 dark:ring-teal-900/60">
                  <Icon className="h-5 w-5" strokeWidth={1.75} />
                </div>
                <h3 className="mt-4 text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-100">{title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">{desc}</p>
              </article>
            </RevealItem>
          ))}
        </RevealGroup>

        <Reveal className="mt-12 rounded-2xl border border-slate-200/80 bg-white p-6 dark:border-slate-800 dark:bg-slate-900/60 sm:p-8">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-teal-700 dark:text-teal-400">{t("home.howEyebrow")}</p>
              <h3 className="mt-2 text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">{t("home.howTitle")}</h3>
            </div>
            <p className="max-w-md text-sm text-slate-600 dark:text-slate-400">{t("home.howDesc")}</p>
          </div>
          <ol className="mt-8 grid gap-8 md:grid-cols-3">
            {steps.map((step) => (
              <li key={step.number} className="relative">
                <span className="inline-flex h-8 items-center rounded-full bg-slate-100 px-3 text-xs font-bold tracking-wide text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                  {step.number}
                </span>
                <p className="mt-4 text-base font-semibold text-slate-900 dark:text-slate-100">{step.title}</p>
                <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">{step.desc}</p>
              </li>
            ))}
          </ol>
        </Reveal>
      </section>

      {/* Documents */}
      <Deferred>
        <section className="border-t border-slate-200/80 py-14 dark:border-slate-800 sm:py-16">
          <Reveal>
            <SectionHeading
              eyebrow={t("home.catalogEyebrow")}
              title={feedIsPersonalized ? t("home.recommendedTitleUser") : t("home.recentTitle")}
              description={feedIsPersonalized ? t("home.recommendedDescUser") : t("home.recentDesc")}
              action={catalogLink}
            />
          </Reveal>

          {feedLoading ? (
            <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="overflow-hidden rounded-xl border border-slate-200/80 bg-white dark:border-slate-800 dark:bg-slate-900">
                  <Skeleton className="aspect-[4/3] w-full rounded-none" />
                  <div className="space-y-3 p-4">
                    <Skeleton className="h-4 w-4/5" />
                    <Skeleton className="h-3 w-2/5" />
                  </div>
                </div>
              ))}
            </div>
          ) : feedDocs.length === 0 ? (
            <div className="mt-8 rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center dark:border-slate-700 dark:bg-slate-900/40">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 dark:bg-slate-800">
                <BookOpen className="h-5 w-5 text-slate-500 dark:text-slate-400" />
              </div>
              <p className="mt-4 text-sm font-medium text-slate-900 dark:text-slate-100">{t("home.recentEmpty")}</p>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t("home.recentEmptyHint")}</p>
              <Link
                to="/upload"
                className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500"
              >
                <Upload className="h-4 w-4" /> {t("home.depositFirst")}
              </Link>
            </div>
          ) : (
            <RevealGroup className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4" stagger={0.06}>
              {feedDocs.map((doc) => (
                <RevealItem key={doc.id} className="h-full">
                  <div className="h-full" {...prefetchHandlers(doc.id)}>
                    <DocumentCard doc={doc} />
                  </div>
                </RevealItem>
              ))}
            </RevealGroup>
          )}

          {!user && !feedLoading && feedDocs.length > 0 ? (
            <p className="mt-6 text-sm text-slate-500 dark:text-slate-400">
              {t("home.catalogHint")}
            </p>
          ) : null}
        </section>
      </Deferred>

      {/* Catégories + CTA */}
      <Deferred>
        <section className="border-t border-slate-200/80 py-14 dark:border-slate-800 sm:py-16">
          <div className="grid gap-10 lg:grid-cols-12 lg:items-start">
            <div className="lg:col-span-7">
              <Reveal>
                <SectionHeading
                  eyebrow={t("home.categoriesEyebrow")}
                  title={t("home.categoriesTitle")}
                  description={t("home.categoriesDesc")}
                />
              </Reveal>

              {categoriesLoading ? (
                <div className="mt-6 flex flex-wrap gap-2">
                  {Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-10 w-28 rounded-full" />)}
                </div>
              ) : topCategories.length === 0 ? (
                <p className="mt-6 text-sm text-slate-500 dark:text-slate-400">{t("home.categoriesEmpty")}</p>
              ) : (
                <RevealGroup className="mt-6 flex flex-wrap gap-2" stagger={0.03}>
                  {topCategories.slice(0, 10).map((category) => (
                    <RevealItem key={category.id}>
                      <Link
                        to={`/documents?category=${encodeURIComponent(category.name)}`}
                        className="inline-flex min-h-10 items-center rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:border-teal-300 hover:bg-teal-50 hover:text-teal-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-teal-700 dark:hover:bg-teal-950/30 dark:hover:text-teal-300"
                      >
                        {formatCategoryName(category.name, t)}
                      </Link>
                    </RevealItem>
                  ))}
                </RevealGroup>
              )}
            </div>

            <Reveal className="lg:col-span-5" delay={80}>
              <div className="rounded-2xl border border-slate-200/80 bg-white p-6 dark:border-slate-800 dark:bg-slate-900/60 sm:p-7">
                <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                  <Layers className="h-5 w-5" strokeWidth={1.75} />
                </div>
                <h3 className="mt-4 text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
                  {user ? t("home.finalTitleUser") : t("home.finalTitleGuest")}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                  {user ? t("home.finalDescUser") : t("home.finalDescGuest")}
                </p>
                <div className="mt-6 flex flex-col gap-3 sm:flex-row">
                  <Link
                    to={primaryCta.to}
                    className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500"
                  >
                    <PrimaryIcon className="h-4 w-4" />
                    {primaryCta.label}
                  </Link>
                  <Link
                    to="/documents"
                    className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-transparent dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    {t("home.viewCatalog")}
                  </Link>
                </div>
                <p className="mt-4 text-xs leading-relaxed text-slate-500 dark:text-slate-500">
                  {t("home.finalNote")}
                </p>
              </div>
            </Reveal>
          </div>
        </section>
      </Deferred>

      <InstallBanner />
    </div>
  );
}
