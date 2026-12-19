import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  AlertTriangle,
  ArrowRight,
  BadgeCheck,
  Banknote,
  BookOpen,
  Check,
  ChevronDown,
  Coins,
  CreditCard,
  Crown,
  FileCheck2,
  HelpCircle,
  Info,
  Layers,
  Lock,
  Mail,
  Percent,
  Rocket,
  ScrollText,
  ShieldCheck,
  Sparkles,
  Store,
  Tag,
  Timer,
  UserCheck,
  Wallet
} from "lucide-react";
import { useSiteSettings } from "../context/SiteSettingsContext";
import useSeo from "../hooks/useSeo";
import { SALES_ENABLED } from "../config/features";

function SectionHeading({ eyebrow, title, description }) {
  return (
    <div className="mx-auto max-w-3xl text-center">
      {eyebrow && (
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-teal-700 dark:text-teal-400">{eyebrow}</p>
      )}
      <h2 className="mt-2 text-balance text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl dark:text-white">{title}</h2>
      {description && <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-400 sm:text-base">{description}</p>}
    </div>
  );
}

function FeatureList({ items }) {
  return (
    <ul className="mt-5 space-y-2.5">
      {items.map((item) => (
        <li key={item} className="flex gap-2.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          <Check className="mt-0.5 h-4 w-4 shrink-0 text-teal-600 dark:text-teal-400" strokeWidth={2.25} aria-hidden="true" />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

function SummaryTile({ icon: Icon, label, value, hint, tone = "teal" }) {
  const tones = {
    teal: "bg-teal-50 text-teal-700 dark:bg-teal-500/10 dark:text-teal-300",
    sky: "bg-sky-50 text-sky-700 dark:bg-sky-500/10 dark:text-sky-300",
    amber: "bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300",
    violet: "bg-violet-50 text-violet-700 dark:bg-violet-500/10 dark:text-violet-300"
  };
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-900">
      <span className={`inline-flex h-9 w-9 items-center justify-center rounded-xl ${tones[tone]}`}>
        <Icon className="h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
      </span>
      <p className="mt-3 text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">{label}</p>
      <p className="mt-1 text-lg font-semibold leading-tight text-slate-900 dark:text-white">{value}</p>
      <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">{hint}</p>
    </div>
  );
}

function ConditionCard({ icon: Icon, title, text }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-900">
      <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
        <Icon className="h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
      </span>
      <h3 className="mt-3 text-sm font-semibold text-slate-900 dark:text-slate-100">{title}</h3>
      <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">{text}</p>
    </div>
  );
}

function FaqItem({ question, answer }) {
  return (
    <details className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-sm open:shadow-md dark:border-slate-700 dark:bg-slate-900">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-semibold text-slate-900 marker:content-none dark:text-slate-100">
        <span>{question}</span>
        <ChevronDown className="h-4 w-4 shrink-0 text-slate-500 transition-transform group-open:rotate-180 dark:text-slate-400" aria-hidden="true" />
      </summary>
      <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-400">{answer}</p>
    </details>
  );
}

export default function Offers() {
  const { t, i18n } = useTranslation();
  const {
    commissionRate,
    payoutDelayHours,
    minDocumentPrice,
    minPayout,
    maxPayout,
    featuredCostCredits,
    featuredDurationDays,
    creditsParUpload,
    creditPacks
  } = useSiteSettings();

  useSeo({
    title: t("offers.seoTitle"),
    description: t("offers.seoDesc")
  });

  const locale = (i18n.resolvedLanguage || i18n.language || "fr").startsWith("en") ? "en-US" : "fr-FR";
  const money = (value) =>
    `${new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(Number(value) || 0)} FCFA`;
  const decimal = (value) =>
    new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(Number(value) || 0);

  const rate = Number.isFinite(Number(commissionRate))
    ? Math.min(Math.max(Number(commissionRate), 0), 0.5)
    : 0.1;
  const commissionPercent = Number((rate * 100).toFixed(2));
  const sellerPercent = Number((100 - commissionPercent).toFixed(2));
  const delayHours = Math.max(0, Number(payoutDelayHours) || 0);
  const minPrice = Math.max(0, Number(minDocumentPrice) || 0);
  const minPayoutValue = Math.max(0, Number(minPayout) || 0);
  const maxPayoutValue = Math.max(0, Number(maxPayout) || 0);
  const featuredCredits = Math.max(0, Number(featuredCostCredits) || 0);
  const featuredDays = Math.max(0, Number(featuredDurationDays) || 0);
  const uploadCredits = Math.max(0, Number(creditsParUpload) || 0);

  const packs = (Array.isArray(creditPacks) ? creditPacks : []).map((pack) => ({
    ...pack,
    totalCredits: Math.max(0, Number(pack.credits) || 0) + Math.max(0, Number(pack.bonus) || 0)
  }));
  const bestPackId = packs.reduce((best, pack) => {
    if (pack.totalCredits <= 0) return best;
    const unitPrice = Number(pack.price) / pack.totalCredits;
    if (!best || unitPrice < best.unitPrice) return { id: pack.id, unitPrice };
    return best;
  }, null)?.id;

  const examples = [1000, 2500, 5000].map((price) => {
    const fee = Number((price * rate).toFixed(2));
    return { price, fee, share: Number((price - fee).toFixed(2)) };
  });

  const payoutRange = maxPayoutValue > 0
    ? (minPayoutValue > 0
      ? t("offers.summary.payoutRangeValue", { min: money(minPayoutValue), max: money(maxPayoutValue) })
      : t("offers.summary.payoutUpToValue", { max: money(maxPayoutValue) }))
    : (minPayoutValue > 0
      ? t("offers.summary.payoutFromValue", { min: money(minPayoutValue) })
      : t("offers.summary.payoutNoneValue"));
  const minPriceLabel = minPrice > 0 ? money(minPrice) : t("offers.noMinimum");

  const sellerSteps = [1, 2, 3, 4].map((step) => ({
    title: t(`offers.sellerFlow.step${step}Title`),
    text: t(`offers.sellerFlow.step${step}Text`)
  }));
  const buyerSteps = [1, 2, 3, 4].map((step) => ({
    title: t(`offers.buyerFlow.step${step}Title`),
    text: t(`offers.buyerFlow.step${step}Text`)
  }));

  const conditionKeys = [
    { key: "account", icon: UserCheck },
    { key: "content", icon: FileCheck2 },
    { key: "pricing", icon: Percent },
    { key: "payment", icon: CreditCard },
    { key: "credits", icon: Coins },
    { key: "payouts", icon: Banknote },
    { key: "disputes", icon: ShieldCheck },
    { key: "private", icon: Lock },
    { key: "featured", icon: Rocket },
    { key: "badge", icon: BadgeCheck },
    { key: "abuse", icon: AlertTriangle },
    { key: "changes", icon: ScrollText },
    { key: "taxes", icon: Wallet },
    { key: "support", icon: Mail }
  ];

  const faqKeys = [1, 2, 3, 4, 5, 6, 7];

  return (
    <div className="mx-auto max-w-6xl py-6 sm:py-12">
      {/* Hero */}
      <section className="relative overflow-hidden rounded-3xl border border-slate-200 bg-gradient-to-br from-white via-teal-50/60 to-sky-50/70 px-4 py-8 shadow-sm sm:px-10 sm:py-14 dark:border-slate-700 dark:from-slate-900 dark:via-slate-900 dark:to-teal-950/40">
        <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-teal-200/40 blur-3xl dark:bg-teal-500/10" aria-hidden="true" />
        <div className="relative mx-auto max-w-3xl text-center sm:mx-0 sm:text-left">
          <p className="mx-auto inline-flex items-center gap-2 rounded-full border border-teal-200 bg-white/80 px-3 py-1 text-xs font-semibold uppercase tracking-[0.14em] text-teal-800 sm:mx-0 dark:border-teal-500/30 dark:bg-teal-500/10 dark:text-teal-200">
            <Tag className="h-3.5 w-3.5" aria-hidden="true" />
            {t("offers.eyebrow")}
          </p>
          <h1 className="mt-3 text-balance text-2xl font-semibold leading-[1.1] tracking-tight text-slate-900 sm:mt-4 sm:text-4xl lg:text-[2.75rem] dark:text-white">
            {t("offers.title")}
          </h1>
          <p className="mx-auto mt-3 max-w-2xl text-sm leading-relaxed text-slate-600 sm:mx-0 sm:mt-4 sm:text-base dark:text-slate-300">
            {t("offers.subtitle")}
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2.5 sm:mt-7 sm:justify-start sm:gap-3">
            <Link
              to="/documents"
              className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-teal-800 active:scale-[0.98]"
            >
              <BookOpen className="h-4 w-4" aria-hidden="true" />
              {t("offers.ctaCatalog")}
            </Link>
            {SALES_ENABLED && (
              <Link
                to="/vendre"
                className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-100 active:scale-[0.98] dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
              >
                <Store className="h-4 w-4" aria-hidden="true" />
                {t("offers.ctaSell")}
              </Link>
            )}
            <Link
              to="/credits"
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-teal-200 bg-teal-50 px-5 py-2.5 text-sm font-semibold text-teal-800 transition-colors hover:bg-teal-100 active:scale-[0.98] dark:border-teal-500/30 dark:bg-teal-500/10 dark:text-teal-200 dark:hover:bg-teal-500/20"
            >
              <Coins className="h-4 w-4" aria-hidden="true" />
              {t("offers.ctaCredits")}
            </Link>
          </div>
          <p className="mx-auto mt-4 flex w-fit items-start justify-center gap-2 text-xs leading-relaxed text-slate-500 sm:mx-0 sm:mt-5 sm:justify-start dark:text-slate-400">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{t("offers.updatedAt")}</span>
          </p>
        </div>
      </section>

      {/* Summary */}
      <section className="mt-8 sm:mt-10" aria-labelledby="offers-summary-title">
        <h2 id="offers-summary-title" className="sr-only">{t("offers.summary.title")}</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <SummaryTile
            icon={Percent}
            tone="teal"
            label={t("offers.summary.commissionLabel")}
            value={t("offers.summary.commissionValue", { rate: decimal(commissionPercent) })}
            hint={t("offers.summary.commissionHint")}
          />
          <SummaryTile
            icon={Timer}
            tone="sky"
            label={t("offers.summary.delayLabel")}
            value={t("offers.summary.delayValue", { hours: delayHours })}
            hint={t("offers.summary.delayHint")}
          />
          <SummaryTile
            icon={Banknote}
            tone="amber"
            label={t("offers.summary.payoutLabel")}
            value={payoutRange}
            hint={t("offers.summary.payoutHint")}
          />
          <SummaryTile
            icon={Rocket}
            tone="violet"
            label={t("offers.summary.featuredLabel")}
            value={t("offers.summary.featuredValue", { cost: featuredCredits, days: featuredDays })}
            hint={t("offers.summary.featuredHint")}
          />
        </div>
      </section>

      {/* Plans */}
      <section className="mt-14 sm:mt-16" aria-labelledby="offers-plans-title">
        <SectionHeading
          eyebrow={t("offers.plans.eyebrow")}
          title={t("offers.plans.title")}
          description={t("offers.plans.desc")}
        />
        <h2 id="offers-plans-title" className="sr-only">{t("offers.plans.title")}</h2>
        <div className="mt-8 grid gap-4 lg:grid-cols-3">
          {/* Reader */}
          <article className="flex flex-col rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-700 dark:bg-slate-900">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-sky-50 text-sky-700 dark:bg-sky-500/10 dark:text-sky-300">
              <BookOpen className="h-5 w-5" aria-hidden="true" />
            </span>
            <h3 className="mt-4 text-lg font-semibold text-slate-900 dark:text-white">{t("offers.plans.reader.title")}</h3>
            <p className="mt-1 text-sm leading-relaxed text-slate-500 dark:text-slate-400">{t("offers.plans.reader.desc")}</p>
            <p className="mt-4 text-2xl font-semibold text-slate-900 dark:text-white">{t("offers.plans.reader.price")}</p>
            <FeatureList
              items={[
                t("offers.plans.reader.feature1", { count: uploadCredits }),
                t("offers.plans.reader.feature2"),
                t("offers.plans.reader.feature3"),
                t("offers.plans.reader.feature4")
              ]}
            />
            <Link
              to="/register"
              className="mt-auto inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-300 px-4 py-2.5 pt-2.5 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-100 dark:border-slate-600 dark:text-slate-100 dark:hover:bg-slate-800"
            >
              {t("offers.plans.reader.cta")}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </article>

          {/* Credits */}
          <article className="relative flex flex-col rounded-2xl border-2 border-teal-600 bg-white p-6 shadow-md dark:border-teal-400 dark:bg-slate-900">
            <span className="absolute -top-3 left-6 rounded-full bg-teal-700 px-3 py-1 text-[0.65rem] font-semibold uppercase tracking-wide text-white dark:bg-teal-500 dark:text-slate-950">
              {t("offers.plans.credits.badge")}
            </span>
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-700 dark:bg-teal-500/10 dark:text-teal-300">
              <Coins className="h-5 w-5" aria-hidden="true" />
            </span>
            <h3 className="mt-4 text-lg font-semibold text-slate-900 dark:text-white">{t("offers.plans.credits.title")}</h3>
            <p className="mt-1 text-sm leading-relaxed text-slate-500 dark:text-slate-400">{t("offers.plans.credits.desc")}</p>
            <p className="mt-4 text-2xl font-semibold text-slate-900 dark:text-white">
              {packs.length > 0 ? t("offers.plans.credits.price", { price: money(Math.min(...packs.map((pack) => Number(pack.price) || 0))) }) : t("offers.plans.credits.priceFallback")}
            </p>
            <FeatureList
              items={[
                t("offers.plans.credits.feature1"),
                t("offers.plans.credits.feature2"),
                t("offers.plans.credits.feature3"),
                t("offers.plans.credits.feature4")
              ]}
            />
            <Link
              to="/credits"
              className="mt-auto inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 pt-2.5 text-sm font-semibold text-white transition-colors hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500"
            >
              {t("offers.plans.credits.cta")}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </article>

          {/* Seller */}
          <article className="flex flex-col rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-700 dark:bg-slate-900">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300">
              <Store className="h-5 w-5" aria-hidden="true" />
            </span>
            <h3 className="mt-4 text-lg font-semibold text-slate-900 dark:text-white">{t("offers.plans.seller.title")}</h3>
            <p className="mt-1 text-sm leading-relaxed text-slate-500 dark:text-slate-400">{t("offers.plans.seller.desc")}</p>
            <p className="mt-4 text-2xl font-semibold text-slate-900 dark:text-white">
              {t("offers.plans.seller.price", { rate: decimal(commissionPercent) })}
            </p>
            <FeatureList
              items={[
                t("offers.plans.seller.feature1", { amount: minPriceLabel }),
                t("offers.plans.seller.feature2", { rate: decimal(sellerPercent) }),
                t("offers.plans.seller.feature3", { hours: delayHours }),
                t("offers.plans.seller.feature4")
              ]}
            />
            <Link
              to={SALES_ENABLED ? "/vendeur" : "/contact"}
              className="mt-auto inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-300 px-4 py-2.5 pt-2.5 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-100 dark:border-slate-600 dark:text-slate-100 dark:hover:bg-slate-800"
            >
              {SALES_ENABLED ? t("offers.plans.seller.cta") : t("offers.plans.seller.ctaContact")}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </article>
        </div>
        <p className="mx-auto mt-5 max-w-3xl text-center text-xs leading-relaxed text-slate-500 dark:text-slate-400">
          {t("offers.plans.note")}
        </p>
      </section>

      {/* Credit packs */}
      {packs.length > 0 && (
        <section className="mt-14 sm:mt-16" aria-labelledby="offers-packs-title">
          <SectionHeading
            eyebrow={t("offers.packs.eyebrow")}
            title={t("offers.packs.title")}
            description={t("offers.packs.desc")}
          />
          <h2 id="offers-packs-title" className="sr-only">{t("offers.packs.title")}</h2>
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {packs.map((pack) => {
              const isBest = pack.id === bestPackId && packs.length > 1;
              return (
                <div
                  key={pack.id}
                  className={`relative flex flex-col rounded-2xl border bg-white p-5 shadow-sm dark:bg-slate-900 ${
                    isBest ? "border-teal-600 dark:border-teal-400" : "border-slate-200 dark:border-slate-700"
                  }`}
                >
                  {isBest && (
                    <span className="absolute -top-3 left-5 inline-flex items-center gap-1 rounded-full bg-teal-700 px-2.5 py-1 text-[0.65rem] font-semibold uppercase tracking-wide text-white dark:bg-teal-500 dark:text-slate-950">
                      <Crown className="h-3 w-3" aria-hidden="true" />
                      {t("offers.packs.bestValue")}
                    </span>
                  )}
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{pack.label}</h3>
                  <p className="mt-2 flex items-baseline gap-1.5">
                    <span className="text-3xl font-semibold tracking-tight text-slate-900 dark:text-white">{pack.credits}</span>
                    <span className="text-sm text-slate-500 dark:text-slate-400">{t("offers.packs.credits")}</span>
                  </p>
                  {Number(pack.bonus) > 0 && (
                    <p className="mt-1 inline-flex w-fit items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-700 dark:bg-amber-500/10 dark:text-amber-300">
                      <Sparkles className="h-3 w-3" aria-hidden="true" />
                      {t("offers.packs.bonus", { bonus: pack.bonus })}
                    </p>
                  )}
                  <p className="mt-3 text-lg font-semibold text-slate-900 dark:text-white">{money(pack.price)}</p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    {t("offers.packs.total", { total: pack.totalCredits })}
                    {pack.totalCredits > 0 && (
                      <> · {t("offers.packs.unit", { price: money(Number(pack.price) / pack.totalCredits) })}</>
                    )}
                  </p>
                  <Link
                    to="/credits"
                    className={`mt-5 inline-flex min-h-11 items-center justify-center rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors ${
                      isBest
                        ? "bg-teal-700 text-white hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500"
                        : "border border-slate-300 text-slate-800 hover:bg-slate-100 dark:border-slate-600 dark:text-slate-100 dark:hover:bg-slate-800"
                    }`}
                  >
                    {t("offers.packs.cta")}
                  </Link>
                </div>
              );
            })}
          </div>
          <p className="mx-auto mt-5 max-w-3xl text-center text-xs leading-relaxed text-slate-500 dark:text-slate-400">
            {t("offers.packs.note")}
          </p>
        </section>
      )}

      {/* Flows */}
      <section className="mt-14 sm:mt-16" aria-labelledby="offers-flow-title">
        <SectionHeading
          eyebrow={t("offers.flows.eyebrow")}
          title={t("offers.flows.title")}
          description={t("offers.flows.desc")}
        />
        <h2 id="offers-flow-title" className="sr-only">{t("offers.flows.title")}</h2>
        <div className="mt-8 grid gap-4 lg:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-700 dark:bg-slate-900">
            <h3 className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-white">
              <BookOpen className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
              {t("offers.buyerFlow.title")}
            </h3>
            <ol className="mt-5 space-y-4">
              {buyerSteps.map((step, index) => (
                <li key={step.title} className="flex gap-3">
                  <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-sky-50 text-xs font-semibold text-sky-700 dark:bg-sky-500/10 dark:text-sky-300">
                    {index + 1}
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{step.title}</p>
                    <p className="mt-0.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">{step.text}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-700 dark:bg-slate-900">
            <h3 className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-white">
              <Store className="h-4 w-4 text-teal-600 dark:text-teal-400" aria-hidden="true" />
              {t("offers.sellerFlow.title")}
            </h3>
            <ol className="mt-5 space-y-4">
              {sellerSteps.map((step, index) => (
                <li key={step.title} className="flex gap-3">
                  <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-teal-50 text-xs font-semibold text-teal-700 dark:bg-teal-500/10 dark:text-teal-300">
                    {index + 1}
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{step.title}</p>
                    <p className="mt-0.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">{step.text}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      {/* Commission */}
      <section className="mt-14 sm:mt-16" aria-labelledby="offers-commission-title">
        <SectionHeading
          eyebrow={t("offers.commission.eyebrow")}
          title={t("offers.commission.title")}
          description={t("offers.commission.desc", { rate: decimal(commissionPercent) })}
        />
        <h2 id="offers-commission-title" className="sr-only">{t("offers.commission.title")}</h2>
        <div className="mx-auto mt-8 max-w-3xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-900">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:bg-slate-800/60 dark:text-slate-400">
              <tr>
                <th scope="col" className="px-4 py-3 font-semibold">{t("offers.commission.priceLabel")}</th>
                <th scope="col" className="px-4 py-3 font-semibold">{t("offers.commission.feeLabel", { rate: decimal(commissionPercent) })}</th>
                <th scope="col" className="px-4 py-3 text-right font-semibold">{t("offers.commission.shareLabel")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {examples.map((example) => (
                <tr key={example.price}>
                  <td className="px-4 py-3 font-medium text-slate-900 dark:text-slate-100">{money(example.price)}</td>
                  <td className="px-4 py-3 text-slate-600 dark:text-slate-400">{money(example.fee)}</td>
                  <td className="px-4 py-3 text-right font-semibold text-teal-700 dark:text-teal-300">{money(example.share)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mx-auto mt-4 max-w-3xl space-y-2 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs leading-relaxed text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
          <p className="flex items-start gap-2">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{t("offers.commission.note1")}</span>
          </p>
          <p className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{t("offers.commission.note2", { delay: delayHours })}</span>
          </p>
        </div>
      </section>

      {/* Options */}
      <section className="mt-14 sm:mt-16" aria-labelledby="offers-options-title">
        <SectionHeading
          eyebrow={t("offers.options.eyebrow")}
          title={t("offers.options.title")}
          description={t("offers.options.desc")}
        />
        <h2 id="offers-options-title" className="sr-only">{t("offers.options.title")}</h2>
        <div className="mt-8 grid gap-4 lg:grid-cols-3">
          <article className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-700 dark:bg-slate-900">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-violet-50 text-violet-700 dark:bg-violet-500/10 dark:text-violet-300">
              <Rocket className="h-5 w-5" aria-hidden="true" />
            </span>
            <h3 className="mt-4 text-base font-semibold text-slate-900 dark:text-white">{t("offers.options.featured.title")}</h3>
            <p className="mt-1 text-lg font-semibold text-violet-700 dark:text-violet-300">
              {t("offers.options.featured.price", { cost: featuredCredits, days: featuredDays })}
            </p>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">{t("offers.options.featured.desc")}</p>
            <FeatureList
              items={[
                t("offers.options.featured.point1"),
                t("offers.options.featured.point2"),
                t("offers.options.featured.point3")
              ]}
            />
          </article>
          <article className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-700 dark:bg-slate-900">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
              <BadgeCheck className="h-5 w-5" aria-hidden="true" />
            </span>
            <h3 className="mt-4 text-base font-semibold text-slate-900 dark:text-white">{t("offers.options.badge.title")}</h3>
            <p className="mt-1 text-lg font-semibold text-emerald-700 dark:text-emerald-300">{t("offers.options.badge.price")}</p>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">{t("offers.options.badge.desc")}</p>
            <FeatureList
              items={[
                t("offers.options.badge.point1"),
                t("offers.options.badge.point2"),
                t("offers.options.badge.point3")
              ]}
            />
          </article>
          <article className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-700 dark:bg-slate-900">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300">
              <Layers className="h-5 w-5" aria-hidden="true" />
            </span>
            <h3 className="mt-4 text-base font-semibold text-slate-900 dark:text-white">{t("offers.options.bonus.title")}</h3>
            <p className="mt-1 text-lg font-semibold text-amber-700 dark:text-amber-300">{t("offers.options.bonus.price")}</p>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">{t("offers.options.bonus.desc")}</p>
            <FeatureList
              items={[
                t("offers.options.bonus.point1"),
                t("offers.options.bonus.point2"),
                t("offers.options.bonus.point3")
              ]}
            />
          </article>
        </div>
      </section>

      {/* Conditions */}
      <section className="mt-14 sm:mt-16" aria-labelledby="offers-conditions-title">
        <SectionHeading
          eyebrow={t("offers.conditions.eyebrow")}
          title={t("offers.conditions.title")}
          description={t("offers.conditions.desc")}
        />
        <h2 id="offers-conditions-title" className="sr-only">{t("offers.conditions.title")}</h2>
        <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {conditionKeys.map(({ key, icon }) => (
            <ConditionCard
              key={key}
              icon={icon}
              title={t(`offers.conditions.items.${key}.title`)}
              text={t(`offers.conditions.items.${key}.text`, {
                rate: decimal(commissionPercent),
                delay: delayHours,
                minPrice: minPriceLabel,
                bounds: payoutRange,
                cost: featuredCredits,
                days: featuredDays
              })}
            />
          ))}
        </div>
      </section>

      {/* FAQ */}
      <section className="mt-14 sm:mt-16" aria-labelledby="offers-faq-title">
        <SectionHeading
          eyebrow={t("offers.faq.eyebrow")}
          title={t("offers.faq.title")}
          description={t("offers.faq.desc")}
        />
        <h2 id="offers-faq-title" className="sr-only">{t("offers.faq.title")}</h2>
        <div className="mx-auto mt-8 max-w-3xl space-y-2.5">
          {faqKeys.map((number) => (
            <FaqItem
              key={number}
              question={t(`offers.faq.items.q${number}`)}
              answer={t(`offers.faq.items.a${number}`, {
                rate: decimal(commissionPercent),
                delay: delayHours,
                bounds: payoutRange,
                cost: featuredCredits,
                days: featuredDays
              })}
            />
          ))}
        </div>
      </section>

      {/* Final CTA */}
      <section className="mt-14 overflow-hidden rounded-3xl border border-teal-200 bg-gradient-to-br from-teal-50 via-white to-sky-50 p-6 shadow-sm sm:mt-16 sm:p-10 dark:border-teal-500/30 dark:from-teal-950/40 dark:via-slate-900 dark:to-slate-900">
        <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr] lg:items-center">
          <div>
            <p className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-teal-700 dark:text-teal-300">
              <HelpCircle className="h-4 w-4" aria-hidden="true" />
              {t("offers.final.eyebrow")}
            </p>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl dark:text-white">{t("offers.final.title")}</h2>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-slate-600 dark:text-slate-400">{t("offers.final.text")}</p>
          </div>
          <div className="flex flex-col gap-2.5">
            <Link
              to="/contact"
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-teal-800"
            >
              <Mail className="h-4 w-4" aria-hidden="true" />
              {t("offers.final.contact")}
            </Link>
            <Link
              to="/cgu"
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
            >
              <ScrollText className="h-4 w-4" aria-hidden="true" />
              {t("offers.final.terms")}
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
