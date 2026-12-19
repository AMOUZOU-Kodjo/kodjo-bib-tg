import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArrowLeft } from "lucide-react";

/*
 * Retour de navigation compact et tactile. Les libellés métier restent
 * explicites quand ils existent ; "common.back" sert de repli.
 */
export default function PageBackLink({ to, label, className = "" }) {
  const { t } = useTranslation();
  return (
    <Link
      to={to}
      className={`inline-flex min-h-11 items-center gap-1.5 rounded-lg text-sm font-medium text-slate-600 transition-colors hover:text-teal-700 active:scale-[0.98] dark:text-slate-300 dark:hover:text-teal-300 ${className}`}
    >
      <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span className="truncate">{label || t("common.back")}</span>
    </Link>
  );
}
