import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  ArrowRight,
  BadgeCheck,
  BookOpen,
  Coins,
  CreditCard,
  FileSearch,
  Languages,
  Layers,
  Newspaper,
  RefreshCw,
  Search,
  ShieldCheck,
  ShoppingBag,
  Store,
  Upload,
  Users,
  UserPlus,
  Wallet
} from "lucide-react";
import hero640 from "../assets/hero-640.webp";
import hero960 from "../assets/hero-960.webp";
import hero1280 from "../assets/hero-1280.webp";
import { prefetchHandlers } from "../utils/prefetch";
import { getDocuments, getDocumentStats, getRecommendedDocuments } from "../api/documents";
import { getNews } from "../api/news";
import { DocumentCard } from "../components/documents/DocumentCard";
import { useAuth } from "../context/AuthContext";
import { useSiteSettings } from "../context/SiteSettingsContext";
import { useLiveVersion } from "../context/LiveUpdatesContext";
import InstallBanner from "../components/layout/InstallBanner";
import useSeo from "../hooks/useSeo";
import useCategories from "../hooks/useCategories";
import { SALES_ENABLED } from "../config/features";
import { formatCategoryName } from "../utils/document";
import { Deferred, Reveal, RevealGroup, RevealItem, Skeleton, SkeletonCard } from "../components/ui";

const NEWS_LIMIT = 4;
const CATEGORY_LIMIT = 8;

function formatStat(value) {
  const total = Number(value);
  if (!Number.isFinite(total) || total < 0) return null;
  return new Intl.NumberFormat(undefined).format(total);
}

function SectionHeading({ title, description, align = "left", tone = "light" }) {
  const isDark = tone === "dark";
  const alignClass =
    align === "center"
      ? "mx-auto text-center"
      : "mx-auto text-center sm:mx-0 sm:text-left";
  return (
    <div className={`max-w-3xl ${alignClass}`}>
      <h2 className={`text-2xl font-semibold tracking-tight sm:text-3xl md:text-[2.1rem] ${isDark ? "text-white" : "text-slate-900 dark:text-slate-100"}`}>{title}</h2>
      {description && (
        <p className={`mx-auto mt-3 max-w-prose text-sm leading-relaxed sm:mx-0 sm:text-base ${isDark ? "text-slate-300" : "text-slate-600 dark:text-slate-400"}`}>{description}</p>
      )}
    </div>
  );
}

function NewsPreviewCard({ article }) {
  const { t } = useTranslation();
  const articlePath = String(article.url || "").startsWith("/")
    ? article.url
    : `/actualites/article?url=${encodeURIComponent(article.url)}`;
  return (
    <Link
      to={articlePath}
      state={{ article }}
      className="group flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white transition-colors hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900/60 dark:hover:border-slate-600"
      {...prefetchHandlers(articlePath)}
    >
      <div className="aspect-[16/9] overflow-hidden bg-slate-100 dark:bg-slate-800">
        {article.image ? (
          <img src={article.image} alt={t("news.imageAlt", { title: article.title })} width="1200" height="675" loading="lazy" decoding="async" referrerPolicy="no-referrer" className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full items-center justify-center">
            <Newspaper className="h-10 w-10 text-slate-400 dark:text-slate-500" />
          </div>
        )}
      </div>
      <div className="flex flex-1 flex-col p-4">
        <span className="mb-2 text-xs font-medium text-teal-700 dark:text-teal-300">{article.source}</span>
        <h3 className="line-clamp-2 text-sm font-semibold text-slate-900 dark:text-slate-100 sm:text-base">{article.title}</h3>
        {article.description && <p className="mt-2 line-clamp-2 text-sm text-slate-600 dark:text-slate-400">{article.description}</p>}
      </div>
    </Link>
  );
}

export default function Home() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { allowRegistrations, creditsInitiaux } = useSiteSettings();
  const documentsVersion = useLiveVersion("documents");
  const [query, setQuery] = useState("");

  const [recentDocs, setRecentDocs] = useState([]);
  const [recentLoading, setRecentLoading] = useState(true);

  const [recommendedDocs, setRecommendedDocs] = useState([]);
  const [recommendedLoading, setRecommendedLoading] = useState(true);

  const [stats, setStats] = useState(null);
  const [statsLoading, setStatsLoading] = useState(true);

  const [news, setNews] = useState([]);
  const [newsLoading, setNewsLoading] = useState(true);
  const [newsError, setNewsError] = useState(false);

  const { categories, loading: categoriesLoading } = useCategories();

  useSeo({
    title: t("home.seoTitle"),
    description: t("home.seoDesc"),
    url: `${window.location.origin}/`
  });

  useEffect(() => {
    let active = true;
    setRecentLoading(true);
    getDocuments({ sort: "recent", limit: 12 })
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
    getRecommendedDocuments({ limit: 6 })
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

  const loadNews = useCallback(async () => {
    setNewsLoading(true);
    setNewsError(false);
    try {
      const res = await getNews({ images: 0 });
      setNews((res.data.articles || []).slice(0, NEWS_LIMIT));
    } catch {
      setNews([]);
      setNewsError(true);
    } finally {
      setNewsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadNews();
  }, [loadNews]);

  const topCategories = useMemo(() => {
    const flat = [];
    for (const cat of categories || []) {
      flat.push(cat);
      for (const child of cat.children || []) flat.push({ ...child, parentName: cat.name });
    }
    return flat
      .sort((a, b) => (b.total_count ?? b.document_count ?? 0) - (a.total_count ?? a.document_count ?? 0))
      .slice(0, CATEGORY_LIMIT);
  }, [categories]);

  const welcomeBonus = Number(creditsInitiaux) > 0 ? Number(creditsInitiaux) : 0;
  const primaryCta = user
    ? { to: "/upload", label: t("home.primaryCtaUpload"), icon: Upload }
    : allowRegistrations
      ? {
          to: "/register",
          label: welcomeBonus ? t("home.primaryCtaBonus", { credits: welcomeBonus }) : t("home.primaryCta"),
          icon: UserPlus
        }
      : { to: "/documents", label: t("home.secondaryCta"), icon: BookOpen };

  const finalPrimary = user
    ? { to: "/upload", label: t("home.finalDeposit"), icon: Upload }
    : allowRegistrations
      ? {
          to: "/register",
          label: welcomeBonus ? t("home.finalPrimaryBonus", { credits: welcomeBonus }) : t("home.finalPrimary"),
          icon: UserPlus
        }
      : { to: "/documents", label: t("home.viewCatalog"), icon: BookOpen };

  const submitSearch = (e) => {
    e.preventDefault();
    const trimmed = query.trim();
    navigate(trimmed ? `/documents?q=${encodeURIComponent(trimmed)}` : "/documents");
  };

  const statItems = [
    { icon: BookOpen, label: t("home.statsDocuments"), value: formatStat(stats?.total ?? stats?.public) },
    { icon: Layers, label: t("home.statsCategories"), value: formatStat(stats?.categories) },
    { icon: Users, label: t("home.statsMembers"), value: formatStat(stats?.members) }
  ];

  const pathItems = [
    {
      icon: BookOpen,
      title: t("home.pathExploreTitle"),
      desc: t("home.pathExploreDesc"),
      to: "/documents",
      cta: t("home.pathExploreCta")
    },
    ...(SALES_ENABLED
      ? [
          {
            icon: ShoppingBag,
            title: t("home.pathBuyTitle"),
            desc: t("home.pathBuyDesc"),
            to: "/en-vente",
            cta: t("home.pathBuyCta")
          },
          {
            icon: Store,
            title: t("home.pathSellTitle"),
            desc: t("home.pathSellDesc"),
            to: "/vendre",
            cta: t("home.pathSellCta")
          }
        ]
      : [])
  ];

  const featureItems = [
    { icon: FileSearch, title: t("home.featureLibraryTitle"), desc: t("home.featureLibraryDesc") },
    { icon: Coins, title: t("home.featureCreditsTitle"), desc: t("home.featureCreditsDesc") },
    ...(SALES_ENABLED
      ? [
          { icon: ShoppingBag, title: t("home.featureMarketTitle"), desc: t("home.featureMarketDesc") },
          { icon: Wallet, title: t("home.featureSellerTitle"), desc: t("home.featureSellerDesc") }
        ]
      : []),
    { icon: Languages, title: t("home.featureAiTitle"), desc: t("home.featureAiDesc") },
    { icon: Newspaper, title: t("home.featureNewsTitle"), desc: t("home.featureNewsDesc") },
    { icon: Users, title: t("home.featureCommunityTitle"), desc: t("home.featureCommunityDesc") }
  ];

  const howSteps = [
    { icon: BadgeCheck, title: t("home.howStep1Title"), desc: t("home.howStep1Desc"), step: "01" },
    { icon: BookOpen, title: t("home.howStep2Title"), desc: t("home.howStep2Desc"), step: "02" },
    { icon: CreditCard, title: t("home.howStep3Title"), desc: t("home.howStep3Desc"), step: "03" }
  ];

  const whyItems = [
    { icon: ShieldCheck, title: t("home.whyFreeTitle"), desc: t("home.whyFreeDesc") },
    { icon: Coins, title: t("home.whyCreditsTitle"), desc: t("home.whyCreditsDesc") },
    { icon: CreditCard, title: t("home.whyPwaTitle"), desc: t("home.whyPwaDesc") },
    { icon: Wallet, title: t("home.whyExamTitle"), desc: t("home.whyExamDesc") }
  ];

  return (
    <div className="pb-10 sm:pb-14">
      <section className="full-bleed mt-4 border-b border-slate-200/80 bg-slate-50 sm:mt-6 dark:border-slate-800 dark:bg-slate-950">
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8 lg:py-20">
          <div className="grid gap-8 lg:grid-cols-12 lg:items-center lg:gap-12">
            <RevealGroup className="min-w-0 text-center sm:text-left lg:col-span-7" stagger={0.07}>
              <RevealItem>
                <p className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-xs font-semibold uppercase tracking-[0.18em] text-teal-700 sm:justify-start dark:text-teal-400">
                  <span>{t("home.free")}</span>
                  <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
                  <span>{SALES_ENABLED ? t("home.fairShare") : t("home.noAds")}</span>
                </p>
              </RevealItem>

              <RevealItem>
                <h1 className="mx-auto mt-4 max-w-2xl text-balance text-3xl font-semibold leading-[1.12] tracking-tight text-slate-900 sm:mx-0 sm:text-4xl lg:text-[2.9rem] dark:text-white">
                  {t("home.heroTitle")}{" "}
                  <span className="text-teal-700 dark:text-teal-400">{t("home.heroAccent")}</span>
                </h1>
              </RevealItem>

              <RevealItem>
                <p className="mx-auto mt-4 max-w-xl text-sm leading-relaxed text-slate-600 sm:mx-0 sm:text-base dark:text-slate-400">
                  {t("home.heroDesc")}
                </p>
              </RevealItem>

              <RevealItem>
                <form onSubmit={submitSearch} className="mx-auto mt-7 max-w-xl sm:mx-0">
                  <div className="flex items-center gap-2 rounded-xl border border-slate-300 bg-white p-1.5 transition-colors focus-within:border-teal-600 focus-within:ring-2 focus-within:ring-teal-600/20 dark:border-slate-700 dark:bg-slate-900">
                    <Search className="ml-2 h-5 w-5 shrink-0 text-slate-400" />
                    <input
                      type="search"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder={t("home.searchPlaceholder")}
                      aria-label={t("home.searchAria")}
                      className="min-w-0 flex-1 bg-transparent px-1 py-2 text-base text-slate-900 placeholder:text-slate-500 focus:outline-none dark:text-slate-100 dark:placeholder:text-slate-400"
                    />
                    <button type="submit" className="min-h-11 shrink-0 rounded-lg border border-teal-200 bg-white px-4 py-2.5 text-sm font-semibold text-teal-700 transition-colors hover:bg-teal-50 dark:border-teal-800 dark:bg-slate-800 dark:text-teal-300 dark:hover:bg-slate-700 sm:px-5">
                      {t("home.searchBtn")}
                    </button>
                  </div>
                </form>
              </RevealItem>

              <RevealItem>
                <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
                  <Link
                    to={primaryCta.to}
                    className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-teal-700 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-teal-800 sm:text-base"
                  >
                    <primaryCta.icon className="h-4 w-4" />
                    {primaryCta.label}
                  </Link>
                  <Link
                    to="/documents"
                    className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900 sm:text-base dark:text-slate-200 dark:hover:bg-slate-800 dark:hover:text-white"
                  >
                    {t("home.secondaryCta")}
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                  {SALES_ENABLED && (
                    <Link
                      to="/en-vente"
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-sm font-semibold text-teal-700 transition-colors hover:bg-teal-50 dark:text-teal-300 dark:hover:bg-teal-500/10"
                    >
                      <ShoppingBag className="h-4 w-4" />
                      {t("home.viewMarket")}
                    </Link>
                  )}
                </div>
              </RevealItem>

              <RevealItem>
                <p className="mx-auto mt-6 max-w-xl text-xs leading-relaxed text-slate-500 sm:mx-0 dark:text-slate-400">
                  {t("home.reassurance")}
                </p>
              </RevealItem>
            </RevealGroup>

            <Reveal as="figure" className="min-w-0 lg:col-span-5" delay={180}>
              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 dark:border-slate-800 dark:bg-slate-900">
                <img
                  src={hero960}
                  srcSet={`${hero640} 640w, ${hero960} 960w, ${hero1280} 1280w`}
                  sizes="(min-width: 1024px) 40vw, 100vw"
                  alt=""
                  width="1600"
                  height="1067"
                  fetchpriority="high"
                  decoding="async"
                  className="aspect-[4/3] w-full object-cover"
                />
              </div>
              <figcaption className="mt-3 text-center text-xs text-slate-500 sm:text-left dark:text-slate-400">
                {t("home.heroImageCaption")}
              </figcaption>
            </Reveal>
          </div>
        </div>
      </section>

      <section className="py-16 sm:py-20">
        <Reveal>
          <SectionHeading title={t("home.pathTitle")} description={t("home.pathDesc")} />
        </Reveal>
        <RevealGroup className={`mt-10 grid gap-x-8 gap-y-10 ${pathItems.length > 1 ? "sm:grid-cols-2 lg:grid-cols-3" : ""}`} stagger={0.08}>
          {pathItems.map(({ icon: Icon, title, desc, to, cta }) => (
            <RevealItem key={title} className="h-full">
              <article className="flex h-full flex-col items-center border-t border-slate-200 pt-6 text-center sm:items-start sm:text-left dark:border-slate-800">
                <Icon className="h-5 w-5 text-teal-700 dark:text-teal-400" strokeWidth={1.75} />
                <h3 className="mt-4 text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-100">{title}</h3>
                <p className="mt-2 flex-1 text-sm leading-relaxed text-slate-600 dark:text-slate-400">{desc}</p>
                <Link to={to} className="group mt-5 inline-flex min-h-11 items-center gap-1.5 py-1 text-sm font-medium text-teal-700 dark:text-teal-400">
                  {cta}
                  <ArrowRight className="h-4 w-4 transition-transform duration-200 ease-out group-hover:translate-x-0.5" strokeWidth={1.75} />
                </Link>
              </article>
            </RevealItem>
          ))}
        </RevealGroup>
      </section>

      {/* Sections sous la ligne de flottaison : rendues à l'approche du
          viewport pour alléger le premier rendu (TBT mobile). */}
      <Deferred rootMargin="200px">
        {(recommendedLoading || recommendedDocs.length > 0) && (
          <section className="py-16 sm:py-20">
            <Reveal>
              <div className="mb-6 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between sm:gap-4">
                <SectionHeading
                  title={t(user ? "home.recommendedTitleUser" : "home.recommendedTitle")}
                  description={t(user ? "home.recommendedDescUser" : "home.recommendedDesc")}
                />
                <Link to="/documents" className="inline-flex min-h-11 shrink-0 items-center gap-1 self-center py-1 text-sm font-medium text-teal-700 hover:underline sm:self-auto dark:text-teal-300">
                  {t("common.seeAll")} <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </Reveal>
            {recommendedLoading ? (
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
                {Array.from({ length: 6 }).map((_, i) => <SkeletonCard key={i} />)}
              </div>
            ) : (
              <RevealGroup className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6" stagger={0.05}>
                {recommendedDocs.map((doc) => (
                  <RevealItem key={doc.id} className="h-full">
                    <DocumentCard doc={doc} />
                  </RevealItem>
                ))}
              </RevealGroup>
            )}
          </section>
        )}

        {(recentLoading || recentDocs.length > 0) && (
          <section className="py-16 sm:py-20">
            <Reveal>
              <div className="mb-6 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between sm:gap-4">
                <SectionHeading title={t("home.recentTitle")} description={t("home.recentDesc")} />
                <Link to="/documents" className="inline-flex min-h-11 shrink-0 items-center gap-1 self-center py-1 text-sm font-medium text-teal-700 hover:underline sm:self-auto dark:text-teal-300">
                  {t("common.seeAll")} <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </Reveal>
            {recentLoading ? (
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
                {Array.from({ length: 6 }).map((_, i) => <SkeletonCard key={i} />)}
              </div>
            ) : (
              <RevealGroup className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6" stagger={0.05}>
                {recentDocs.map((doc) => (
                  <RevealItem key={doc.id} className="h-full">
                    <DocumentCard doc={doc} />
                  </RevealItem>
                ))}
              </RevealGroup>
            )}
          </section>
        )}

        <section className="py-16 sm:py-20">
          <Reveal>
            <SectionHeading title={t("home.featuresTitle")} description={t("home.featuresDesc")} />
          </Reveal>
          <RevealGroup className="mt-10 grid gap-x-12 sm:grid-cols-2" stagger={0.06}>
            {featureItems.map(({ icon: Icon, title, desc }) => (
              <RevealItem key={title}>
                <div className="flex gap-4 border-t border-slate-200 py-6 dark:border-slate-800">
                  <Icon className="mt-0.5 h-5 w-5 shrink-0 text-teal-700 dark:text-teal-400" strokeWidth={1.75} />
                  <div>
                    <h3 className="text-base font-semibold tracking-tight text-slate-900 dark:text-slate-100">{title}</h3>
                    <p className="mt-1.5 max-w-prose text-sm leading-relaxed text-slate-600 dark:text-slate-400">{desc}</p>
                  </div>
                </div>
              </RevealItem>
            ))}
          </RevealGroup>
        </section>

        <section className="py-16 sm:py-20">
          <Reveal>
            <SectionHeading title={t("home.howTitle")} description={t("home.howDesc")} />
          </Reveal>
          <RevealGroup className="mt-10 grid gap-x-10 gap-y-10 md:grid-cols-3" stagger={0.1}>
            {howSteps.map(({ icon: Icon, title, desc, step }) => (
              <RevealItem key={step}>
                <div className="border-t border-slate-200 pt-6 text-center sm:text-left dark:border-slate-800">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium tabular-nums tracking-[0.16em] text-teal-700 dark:text-teal-400">{step}</span>
                    <Icon className="h-5 w-5 text-slate-300 dark:text-slate-600" strokeWidth={1.5} />
                  </div>
                  <h3 className="mt-4 text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-100">{title}</h3>
                  <p className="mt-2 max-w-prose text-sm leading-relaxed text-slate-600 dark:text-slate-400">{desc}</p>
                </div>
              </RevealItem>
            ))}
          </RevealGroup>
        </section>

        <section className="py-16 sm:py-20">
          <Reveal>
            <SectionHeading title={t("home.whyTitle")} description={t("home.whyDesc")} />
          </Reveal>
          <RevealGroup className="mt-10 grid gap-x-12 gap-y-8 sm:grid-cols-2" stagger={0.06}>
            {whyItems.map(({ icon: Icon, title, desc }) => (
              <RevealItem key={title}>
                <div className="border-t border-slate-200 pt-5 text-center sm:text-left dark:border-slate-800">
                  <div className="flex items-center justify-center gap-2.5 sm:justify-start">
                    <Icon className="h-4 w-4 shrink-0 text-teal-700 dark:text-teal-400" strokeWidth={1.75} />
                    <h3 className="text-base font-semibold tracking-tight text-slate-900 dark:text-slate-100">{title}</h3>
                  </div>
                  <p className="mt-2 max-w-prose text-sm leading-relaxed text-slate-600 dark:text-slate-400">{desc}</p>
                </div>
              </RevealItem>
            ))}
          </RevealGroup>
        </section>

        <section className="py-16 sm:py-20">
          <Reveal>
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <SectionHeading title={t("home.discoverTitle")} description={t("home.discoverDesc")} />
              <div className="flex flex-wrap justify-center gap-x-5 gap-y-2 sm:justify-start">
                <Link to="/documents" className="inline-flex min-h-11 items-center gap-1.5 py-1 text-sm font-medium text-teal-700 hover:underline dark:text-teal-300">
                  <BookOpen className="h-4 w-4" /> {t("home.viewCatalog")}
                </Link>
                <Link to="/actualites" className="inline-flex min-h-11 items-center gap-1.5 py-1 text-sm font-medium text-teal-700 hover:underline dark:text-teal-300">
                  <Newspaper className="h-4 w-4" /> {t("home.viewNews")}
                </Link>
              </div>
            </div>
          </Reveal>

          <div className="mt-8 grid gap-8 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <Reveal delay={60}>
                <div className="mb-4 flex items-center justify-between">
                  <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100">{t("home.newsTitle")}</h3>
                  <Link to="/actualites" className="inline-flex min-h-11 items-center py-1 text-sm font-medium text-teal-700 hover:underline dark:text-teal-300">{t("common.seeAll")}</Link>
                </div>
              </Reveal>

              {newsLoading ? (
                <div className="grid gap-4 sm:grid-cols-2">
                  {Array.from({ length: 4 }).map((_, i) => (
                    <div key={i} className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900/60">
                      <Skeleton className="aspect-[16/9] w-full rounded-none" />
                      <div className="space-y-2 p-4">
                        <Skeleton className="h-3 w-20" />
                        <Skeleton className="h-4 w-full" />
                        <Skeleton className="h-4 w-3/4" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : newsError ? (
                <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/20 dark:text-amber-200">
                  <p>{t("home.newsError")}</p>
                  <button type="button" onClick={loadNews} className="mt-3 inline-flex items-center gap-2 rounded-lg bg-amber-100 px-3 py-2 font-medium hover:bg-amber-200 dark:bg-amber-900/40 dark:hover:bg-amber-900/60">
                    <RefreshCw className="h-4 w-4" /> {t("home.newsRetry")}
                  </button>
                </div>
              ) : news.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900/40 dark:text-slate-400">
                  {t("home.newsEmpty")}
                </div>
              ) : (
                <RevealGroup className="grid gap-4 sm:grid-cols-2" stagger={0.06}>
                  {news.map((article) => (
                    <RevealItem key={article.id || article.url} className="h-full">
                      <NewsPreviewCard article={article} />
                    </RevealItem>
                  ))}
                </RevealGroup>
              )}
            </div>

            <div className="lg:col-span-5">
              <Reveal delay={120}>
                <div className="rounded-2xl border border-slate-200/80 bg-white p-5 dark:border-slate-700 dark:bg-slate-900/60 sm:p-6">
                  <div className="mb-4 flex items-center justify-between">
                    <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100">{t("home.categoriesTitle")}</h3>
                    <Layers className="h-5 w-5 text-teal-600 dark:text-teal-300" />
                  </div>

                  {categoriesLoading ? (
                    <div className="flex flex-wrap gap-2">
                      {Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-9 w-28 rounded-full" />)}
                    </div>
                  ) : topCategories.length === 0 ? (
                    <p className="text-sm text-slate-500 dark:text-slate-400">{t("home.categoriesEmpty")}</p>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {topCategories.map((cat) => (
                        <Link
                          key={cat.id || cat.slug}
                          to={`/documents?category=${encodeURIComponent(cat.slug || cat.name)}`}
                          className="inline-flex min-h-11 items-center rounded-full border border-slate-200 bg-slate-50 px-3.5 py-1.5 text-sm font-medium text-slate-700 transition-colors hover:border-teal-300 hover:bg-teal-50 hover:text-teal-800 dark:border-slate-700 dark:bg-slate-900/50 dark:text-slate-300 dark:hover:border-teal-700 dark:hover:bg-teal-950/30 dark:hover:text-teal-200"
                        >
                          {formatCategoryName(cat.name, t)}
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              </Reveal>
            </div>
          </div>
        </section>

        <section className="py-16 sm:py-20">
          <div className="rounded-2xl bg-slate-900 px-6 py-10 dark:bg-slate-800 sm:px-10">
            <Reveal>
              <SectionHeading
                align="center"
                tone="dark"
                title={t("home.statsTitle")}
                description={t("home.statsDesc")}
              />
            </Reveal>
            <RevealGroup className="mx-auto mt-8 grid max-w-5xl gap-3 sm:grid-cols-3" stagger={0.1}>
              {statItems.map((item) => (
                <RevealItem key={item.label}>
                  <div className="rounded-xl border border-white/10 p-5">
                    <div className="flex items-center gap-3">
                      <item.icon className="h-5 w-5 shrink-0 text-teal-400" strokeWidth={1.75} />
                      <div>
                        <p className="text-sm text-slate-300">{item.label}</p>
                        {statsLoading ? (
                          <Skeleton className="mt-2 h-7 w-20 bg-white/10" />
                        ) : (
                          <p className="text-2xl font-semibold tabular-nums text-white sm:text-3xl">
                            {item.value ?? <span className="text-sm font-medium text-slate-400">{t("home.statsUnavailable")}</span>}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                </RevealItem>
              ))}
            </RevealGroup>
          </div>
        </section>

        <Reveal>
          <section className="py-16 sm:py-20">
            <div className="rounded-2xl border border-slate-200/80 bg-white p-6 dark:border-slate-700 dark:bg-slate-900/60 sm:p-8 lg:p-10">
              <div className="mx-auto max-w-3xl text-center">
                <h2 className="text-balance text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 sm:text-3xl md:text-[2.1rem]">{t("home.finalCtaTitle")}</h2>
                <p className="mt-4 text-sm leading-relaxed text-slate-600 dark:text-slate-400 sm:text-base">
                  {welcomeBonus && allowRegistrations && !user ? t("home.finalCtaDesc") : t("home.finalCtaDescNoBonus")}
                </p>
                <div className="mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row">
                  <Link
                    to={finalPrimary.to}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-teal-800 sm:w-auto sm:text-base"
                  >
                    <finalPrimary.icon className="h-4 w-4" />
                    {finalPrimary.label}
                  </Link>
                  {!user && (
                    <Link
                      to={allowRegistrations ? "/upload" : "/documents"}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 sm:w-auto sm:text-base"
                    >
                      <Upload className="h-4 w-4" />
                      {allowRegistrations ? t("home.finalDeposit") : t("home.viewCatalog")}
                    </Link>
                  )}
                  {SALES_ENABLED && (
                    <Link
                      to={user ? "/vendeur" : "/en-vente"}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-sm font-semibold text-teal-700 transition-colors hover:bg-teal-50 dark:text-teal-300 dark:hover:bg-teal-500/10 sm:w-auto sm:text-base"
                    >
                      <Store className="h-4 w-4" />
                      {user ? t("nav.sellerDashboard") : t("home.viewMarket")}
                    </Link>
                  )}
                </div>
              </div>
            </div>
          </section>
        </Reveal>
      </Deferred>
      {/* Placé en fin de page : son apparition différée ne décale pas le
          contenu visible (CLS). */}
      <InstallBanner />
    </div>
  );
}
