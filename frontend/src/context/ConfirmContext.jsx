import { createContext, useCallback, useContext, useRef, useState } from "react";
import { AlertTriangle } from "lucide-react";
import { useTranslation } from "react-i18next";
import useDialog from "../hooks/useDialog";

const ConfirmContext = createContext(() => Promise.resolve(false));

export function ConfirmProvider({ children }) {
  const { t } = useTranslation();
  const [options, setOptions] = useState(null);
  const resolverRef = useRef(null);

  const close = useCallback((result) => {
    setOptions(null);
    const resolve = resolverRef.current;
    resolverRef.current = null;
    resolve?.(result);
  }, []);

  const confirm = useCallback((input = {}) => {
    return new Promise((resolve) => {
      resolverRef.current = resolve;
      const normalized = typeof input === "string" ? { message: input } : input;
      setOptions({
        title: normalized.title || t("common.confirmTitle"),
        message: normalized.message || "",
        confirmLabel: normalized.confirmLabel || t("common.confirm"),
        cancelLabel: normalized.cancelLabel || t("common.cancel"),
        tone: normalized.tone === "primary" ? "primary" : "danger"
      });
    });
  }, [t]);

  const dialogRef = useDialog(() => close(false), Boolean(options));

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {options && (
        <div
          className="fixed inset-0 z-[100] flex items-end justify-center bg-slate-900/60 p-0 backdrop-blur-sm sm:items-center sm:p-4"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) close(false);
          }}
        >
          <div
            ref={dialogRef}
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="confirm-dialog-title"
            aria-describedby={options.message ? "confirm-dialog-desc" : undefined}
            tabIndex={-1}
            className="w-full rounded-t-2xl border border-slate-100 bg-white p-5 shadow-2xl focus:outline-none dark:border-slate-700 dark:bg-slate-800 sm:max-w-md sm:rounded-2xl"
          >
            <div className="flex items-start gap-3">
              <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${options.tone === "danger" ? "bg-red-50 text-red-600 dark:bg-red-950/40 dark:text-red-300" : "bg-teal-50 text-teal-700 dark:bg-teal-950/40 dark:text-teal-300"}`}>
                <AlertTriangle className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <h2 id="confirm-dialog-title" className="text-base font-bold text-slate-900 dark:text-slate-100">
                  {options.title}
                </h2>
                {options.message && (
                  <p id="confirm-dialog-desc" className="mt-1 whitespace-pre-line text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                    {options.message}
                  </p>
                )}
              </div>
            </div>
            <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => close(false)}
                className="w-full rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-900 sm:w-auto"
              >
                {options.cancelLabel}
              </button>
              <button
                type="button"
                onClick={() => close(true)}
                className={`w-full rounded-xl px-4 py-2.5 text-sm font-semibold text-white transition-colors sm:w-auto ${options.tone === "danger" ? "bg-red-600 hover:bg-red-700" : "bg-teal-700 hover:bg-teal-800"}`}
              >
                {options.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </ConfirmContext.Provider>
  );
}

export function useConfirm() {
  return useContext(ConfirmContext);
}
