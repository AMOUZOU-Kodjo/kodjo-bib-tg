import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { FileText } from "lucide-react";
// Build « legacy » : il embarque les polyfills (Promise.withResolvers, Promise.try…)
// dont pdf.js a besoin. Le build standard casse l'aperçu sur les navigateurs
// Android/iOS un peu anciens, sans erreur explicite côté utilisateur.
import * as pdfjsLib from "pdfjs-dist/legacy/build/pdf.mjs";
import pdfWorker from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?url";

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorker;

function PageCanvas({ pdf, pageNumber, width, ratio, rootRef }) {
  const wrapperRef = useRef(null);
  const canvasRef = useRef(null);
  const renderTaskRef = useRef(null);
  const [active, setActive] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    const element = wrapperRef.current;
    if (!element) return undefined;
    if (typeof IntersectionObserver === "undefined") {
      setActive(true);
      return undefined;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setActive(true);
          observer.disconnect();
        }
      },
      { root: rootRef?.current || null, rootMargin: "900px 0px" }
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [rootRef]);

  useEffect(() => {
    if (!active || !pdf || !width) return undefined;
    let cancelled = false;
    const render = async () => {
      setLoading(true);
      setError(false);
      try {
        const pdfPage = await pdf.getPage(pageNumber);
        if (cancelled) return;
        const baseViewport = pdfPage.getViewport({ scale: 1 });
        const viewport = pdfPage.getViewport({ scale: width / baseViewport.width });
        const canvas = canvasRef.current;
        if (!canvas) return;
        const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.floor(viewport.width * pixelRatio);
        canvas.height = Math.floor(viewport.height * pixelRatio);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;
        canvas.style.maxWidth = "100%";
        renderTaskRef.current = pdfPage.render({
          canvasContext: canvas.getContext("2d"),
          viewport,
          transform: pixelRatio === 1 ? undefined : [pixelRatio, 0, 0, pixelRatio, 0, 0]
        });
        await renderTaskRef.current.promise;
      } catch (err) {
        if (!cancelled && err?.name !== "RenderingCancelledException") {
          console.error("Impossible d'afficher la page PDF:", err.message);
          setError(true);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    render();
    return () => {
      cancelled = true;
      renderTaskRef.current?.cancel();
      renderTaskRef.current = null;
    };
  }, [active, pdf, pageNumber, width]);

  if (error) {
    return (
      <div className="flex min-h-[120px] items-center justify-center text-sm text-slate-500 dark:text-slate-400">
        {pageNumber}
      </div>
    );
  }

  const placeholderHeight = Math.max(140, Math.round(width * ratio));

  return (
    <div ref={wrapperRef} className="relative flex w-full justify-center">
      {!active && (
        <div
          style={{ height: placeholderHeight }}
          className="w-full rounded-lg bg-slate-100 dark:bg-slate-800/60"
        />
      )}
      {active && loading && (
        <div className="absolute inset-0 flex items-center justify-center bg-white/70 dark:bg-slate-900/70">
          <div className="h-6 w-6 animate-spin rounded-full border-2 border-teal-600 border-t-transparent" />
        </div>
      )}
      <canvas ref={canvasRef} className={`mx-auto block shadow-sm ${active ? "" : "hidden"}`} />
    </div>
  );
}

export default function PdfPreview({ file, src, title, compact = false }) {
  const { t } = useTranslation();
  const scrollRef = useRef(null);
  const [pdf, setPdf] = useState(null);
  const [numPages, setNumPages] = useState(0);
  const [pageRatio, setPageRatio] = useState(1.4);
  const [width, setWidth] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [fallbackUrl, setFallbackUrl] = useState(null);

  useEffect(() => {
    let cancelled = false;
    let loadingTask = null;
    let createdUrl = null;
    setLoading(true);
    setError(false);
    setFallbackUrl(null);
    setPdf(null);
    setNumPages(0);

    const load = async () => {
      try {
        // On passe les octets directement à pdf.js : pas d'URL de fichier
        // exposée au navigateur, et aucun problème de fetch sur un blob.
        const options = file
          ? { data: new Uint8Array(await file.arrayBuffer()) }
          : { url: src };
        if (cancelled) return;
        loadingTask = pdfjsLib.getDocument(options);
        const loadedPdf = await loadingTask.promise;
        if (cancelled) {
          loadedPdf.destroy().catch(() => {});
          return;
        }
        setPdf(loadedPdf);
        setNumPages(loadedPdf.numPages);
      } catch (err) {
        if (cancelled) return;
        console.error("Impossible de charger l'aperçu PDF:", err.message);
        if (file) {
          // Dernier recours : lecteur PDF intégré au navigateur, sans lien
          // d'ouverture ou de téléchargement proposé par l'interface.
          createdUrl = URL.createObjectURL(file);
          setFallbackUrl(createdUrl);
        } else {
          setError(true);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();

    return () => {
      cancelled = true;
      loadingTask?.destroy().catch(() => {});
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [file, src]);

  useEffect(() => {
    if (!pdf) return undefined;
    let cancelled = false;
    pdf.getPage(1)
      .then((page) => {
        if (cancelled) return;
        const viewport = page.getViewport({ scale: 1 });
        if (viewport.width > 0) setPageRatio(viewport.height / viewport.width);
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [pdf]);

  useEffect(() => {
    const element = scrollRef.current;
    if (!element) return undefined;
    const updateWidth = () => {
      const nextWidth = Math.max(0, Math.floor(element.clientWidth));
      setWidth((current) => (Math.abs(current - nextWidth) < 1 ? current : nextWidth));
    };
    updateWidth();
    const observer = new ResizeObserver(updateWidth);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => () => {
    pdf?.destroy().catch(() => {});
  }, [pdf]);

  if (fallbackUrl) {
    return (
      <div className={`min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-950 ${compact ? "h-full" : ""}`}>
        <iframe
          src={fallbackUrl}
          title={title || t("document.previewFrameTitle")}
          className={`w-full border-0 bg-white dark:bg-slate-950 ${compact ? "h-full min-h-[240px]" : "h-[65vh] min-h-[320px]"}`}
        />
      </div>
    );
  }

  if (error) {
    return (
      <div className={`flex min-h-[240px] flex-col items-center justify-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-6 text-center text-sm text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400 ${compact ? "h-full" : "min-h-[320px]"}`}>
        <FileText className="h-8 w-8 shrink-0" />
        <p>{t("document.pdfPreviewError")}</p>
      </div>
    );
  }

  return (
    <div className={`min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-950 ${compact ? "h-full" : ""}`}>
      <div className={`min-w-0 ${compact ? "h-full w-full" : "w-full"}`}>
        <div
          ref={scrollRef}
          className={`relative w-full min-w-0 overscroll-contain overflow-auto ${compact ? "h-full min-h-[240px]" : "max-h-[65vh] min-h-[320px] md:max-h-[900px]"}`}
        >
          {loading && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-white/80 text-sm text-slate-600 dark:bg-slate-900/80 dark:text-slate-400" aria-live="polite">
              <div className="h-7 w-7 animate-spin rounded-full border-2 border-teal-600 border-t-transparent" />
              {t("document.loadingFullPreview")}
            </div>
          )}
          {!loading && pdf && numPages > 0 && (
            <div className="flex flex-col items-center gap-4 py-4">
              {Array.from({ length: numPages }, (_, i) => (
                <PageCanvas
                  key={i + 1}
                  pdf={pdf}
                  pageNumber={i + 1}
                  width={width}
                  ratio={pageRatio}
                  rootRef={scrollRef}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
