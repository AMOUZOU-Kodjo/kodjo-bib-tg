import { useTranslation } from "react-i18next";
export function Pagination({ page, totalPages, onPageChange }) {
  const { t } = useTranslation();
  if (totalPages <= 1) return null;

  const currentPage = Math.min(Math.max(1, page), totalPages);

  return (
    <nav className="flex items-center justify-start gap-1 overflow-x-auto px-1 pb-2 sm:flex-wrap sm:justify-center sm:overflow-visible">
      <button
        type="button"
        onClick={() => onPageChange(Math.max(1, currentPage - 1))}
        disabled={currentPage <= 1}
        aria-label={t("pagination.previous")}
        className="min-h-11 shrink-0 rounded-lg px-2.5 py-2 text-sm text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed sm:min-h-0 sm:px-3"
      >
        « <span className="hidden sm:inline">{t("pagination.previousLabel")}</span><span className="sm:hidden">{t("pagination.previousShort")}</span>
      </button>
      {Array.from({ length: Math.min(10, totalPages) }, (_, i) => {
        let p;
        if (totalPages <= 10) p = i + 1;
        else if (currentPage <= 5) p = i + 1;
        else if (currentPage >= totalPages - 4) p = totalPages - 9 + i;
        else p = currentPage - 4 + i;
        return (
          <button
            type="button"
            key={p}
            onClick={() => onPageChange(p)}
            aria-current={p === currentPage ? "page" : undefined}
            className={`h-11 w-11 shrink-0 rounded-lg text-sm font-medium sm:h-9 sm:w-9 ${p === currentPage ? "bg-teal-700 text-white" : "text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"}`}
          >
            {p}
          </button>
        );
      })}
      {totalPages > 10 && currentPage < totalPages - 4 && (
        <>
          <span className="shrink-0 px-2 text-slate-500 dark:text-slate-400">...</span>
          <button type="button" onClick={() => onPageChange(totalPages)} className="h-11 w-11 shrink-0 rounded-lg text-sm text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 sm:h-9 sm:w-9">{totalPages}</button>
        </>
      )}
      <button
        type="button"
        onClick={() => onPageChange(Math.min(totalPages, currentPage + 1))}
        disabled={currentPage >= totalPages}
        aria-label={t("pagination.next")}
        className="min-h-11 shrink-0 rounded-lg px-2.5 py-2 text-sm text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed sm:min-h-0 sm:px-3"
      >
        <span className="hidden sm:inline">{t("pagination.nextLabel")}</span><span className="sm:hidden">{t("pagination.nextShort")}</span> »
      </button>
    </nav>
  );
}
