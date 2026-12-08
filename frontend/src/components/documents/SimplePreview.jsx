import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { AlertCircle, Download, FileText, Loader2 } from "lucide-react";
import { getDocumentPreviewContent, getDocumentViewFile } from "../../api/documents";

const SIMPLE_MIME_TYPES = new Set([
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "text/plain",
  "text/csv"
]);

const SIMPLE_EXTENSIONS = new Set(["docx", "xlsx", "pptx", "txt", "csv"]);

export function supportsSimplePreview(mimeType = "", filename = "") {
  const extension = String(filename || "").toLowerCase().split(".").pop();
  const normalizedMimeType = String(mimeType || "").toLowerCase();
  return SIMPLE_MIME_TYPES.has(normalizedMimeType) || SIMPLE_EXTENSIONS.has(extension);
}

function TextPreview({ text }) {
  return (
    <pre className="whitespace-pre-wrap break-words font-sans text-sm leading-6 text-slate-800 dark:text-slate-200">
      {text}
    </pre>
  );
}

function TablePreview({ data, t }) {
  if (!data.rows?.length) {
    return <p className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">{t("document.previewEmpty")}</p>;
  }
  return (
    <div className="overflow-auto rounded-lg border border-slate-200 dark:border-slate-700">
      <table className="min-w-full border-collapse text-left text-xs sm:text-sm">
        <tbody>
          {data.rows.map((row, rowIndex) => (
            <tr key={rowIndex} className={rowIndex === 0 ? "bg-slate-50 font-medium dark:bg-slate-800" : "bg-white dark:bg-slate-900"}>
              {row.map((cell, cellIndex) => (
                <td key={cellIndex} className="max-w-[240px] whitespace-pre-wrap break-words border-b border-slate-100 px-3 py-2 align-top dark:border-slate-700">
                  {cell || "\u00a0"}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function SlidesPreview({ data, t }) {
  if (!data.slides?.length) {
    return <p className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">{t("document.previewEmpty")}</p>;
  }
  return (
    <div className="space-y-3">
      {data.slides.map((slide) => (
        <section key={slide.number} className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800">
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-teal-700 dark:text-teal-300">
            {t("document.previewSlide", { number: slide.number })}
          </h3>
          {slide.lines.length ? (
            <ul className="list-disc space-y-1 pl-5 text-sm text-slate-800 dark:text-slate-200">
              {slide.lines.map((line, index) => (
                <li key={index}>{line}</li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-slate-500 dark:text-slate-400">{t("document.previewEmpty")}</p>
          )}
        </section>
      ))}
    </div>
  );
}

export default function SimplePreview({ doc, enabled = true, compact = false }) {
  const { t } = useTranslation();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!enabled || !doc?.id) return undefined;
    let active = true;
    setData(null);
    setError("");
    setLoading(true);
    getDocumentPreviewContent(doc.id)
      .then((response) => {
        if (active) setData(response.data);
      })
      .catch((err) => {
        if (active) {
          setError(err.response?.data?.error?.message || t("document.previewLoadError"));
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [doc?.id, enabled, t]);

  if (!supportsSimplePreview(doc?.mime_type, doc?.original_filename)) return null;

  if (loading) {
    return (
      <div className="flex h-full min-h-[240px] flex-col items-center justify-center gap-2 text-sm text-slate-600 dark:text-slate-400">
        <Loader2 className="h-7 w-7 animate-spin text-teal-700 dark:text-teal-300" />
        {t("document.loadingFullPreview")}
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex h-full min-h-[240px] flex-col items-center justify-center gap-3 px-6 text-center text-sm text-slate-600 dark:text-slate-400">
        <AlertCircle className="h-8 w-8 text-amber-600 dark:text-amber-400" />
        <p>{error}</p>
        <a
          href={getDocumentViewFile(doc.id)}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800"
        >
          <Download className="h-4 w-4" />
          {t("common.download")}
        </a>
      </div>
    );
  }

  if (!data) return null;

  return (
    <div className={`h-full max-h-[900px] overflow-auto bg-white dark:bg-slate-900 ${compact ? "min-h-[240px] p-3" : "min-h-[380px] p-4 sm:p-6"}`}>
      <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
        <FileText className="h-4 w-4" />
        {t("document.simplifiedPreview")}
      </div>
      {data.kind === "text" && <TextPreview text={data.text} />}
      {data.kind === "table" && <TablePreview data={data} t={t} />}
      {data.kind === "slides" && <SlidesPreview data={data} t={t} />}
      {data.truncated && (
        <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">{t("document.previewTruncated")}</p>
      )}
    </div>
  );
}
