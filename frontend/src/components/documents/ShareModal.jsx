import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import QRCode from "qrcode";
import toast from "react-hot-toast";
import { Copy, Download, Facebook, Linkedin, Mail, MessageCircle, QrCode, Send, Share2, Twitter, X } from "lucide-react";
import useDialog from "../../hooks/useDialog";

export default function ShareModal({ url, title, description, onClose }) {
  const { t } = useTranslation();
  const dialogRef = useDialog(onClose);
  const [qrCode, setQrCode] = useState("");
  const [qrError, setQrError] = useState(false);

  useEffect(() => {
    let active = true;
    setQrCode(""); setQrError(false);
    QRCode.toDataURL(url, { width: 512, margin: 2, errorCorrectionLevel: "M", color: { dark: "#0f766e", light: "#ffffff" } })
      .then((dataUrl) => { if (active) setQrCode(dataUrl); })
      .catch(() => { if (active) setQrError(true); });
    return () => { active = false; };
  }, [url]);

  const text = encodeURIComponent(title);
  const encodedUrl = encodeURIComponent(url);
  const message = encodeURIComponent(`${title}${description ? ` — ${description}` : ""} ${url}`);
  const links = [
    { label: "WhatsApp", href: `https://wa.me/?text=${message}`, icon: MessageCircle, className: "bg-[#0b7a52] text-white hover:bg-[#096b48]" },
    { label: "Telegram", href: `https://t.me/share/url?url=${encodedUrl}&text=${text}`, icon: Send, className: "bg-[#1876a8] text-white hover:bg-[#136089]" },
    { label: "Facebook", href: `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`, icon: Facebook, className: "bg-[#1064cf] text-white hover:bg-[#0d56b3]" },
    { label: "X / Twitter", href: `https://twitter.com/intent/tweet?url=${encodedUrl}&text=${text}`, icon: Twitter, className: "bg-slate-900 text-white hover:bg-black" },
    { label: "LinkedIn", href: `https://www.linkedin.com/sharing/share-offsite/?url=${encodedUrl}`, icon: Linkedin, className: "bg-[#0A66C2] text-white hover:bg-[#084f96]" },
    { label: t("shareModal.email"), href: `mailto:?subject=${text}&body=${message}`, icon: Mail, className: "bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-900/40" }
  ];

  const copyLink = async () => {
    try { await navigator.clipboard.writeText(url); toast.success(t("share.copied")); }
    catch { toast.error(t("share.copyError")); }
  };
  const nativeShare = async () => { try { await navigator.share({ title, text: description || title, url }); } catch {} };

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center p-0 sm:items-center sm:p-4">
      <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={onClose} />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="share-modal-title"
        tabIndex={-1}
        className="relative max-h-[90dvh] w-full overflow-y-auto rounded-t-2xl bg-white dark:bg-slate-800 p-5 shadow-2xl sm:max-w-lg sm:rounded-2xl sm:p-6 focus:outline-none"
      >
        <div className="mb-5 flex items-start justify-between gap-4">
          <div className="flex min-w-0 items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-teal-50 dark:bg-teal-950/40"><Share2 className="h-5 w-5 text-teal-700 dark:text-teal-300" /></div>
            <div className="min-w-0">
              <h2 id="share-modal-title" className="text-lg font-bold text-slate-900 dark:text-slate-100">{t("shareModal.title")}</h2>
              <p className="line-clamp-1 text-sm text-slate-500 dark:text-slate-400">{title}</p>
            </div>
          </div>
          <button onClick={onClose} className="rounded-lg p-2 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-300" aria-label={t("common.close")}><X className="h-5 w-5" /></button>
        </div>
        <div className="mb-5 flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-2">
          <input readOnly value={url} onFocus={(e) => e.target.select()} className="min-w-0 flex-1 bg-transparent px-2 text-xs font-mono text-slate-700 dark:text-slate-300 focus:outline-none" aria-label={t("shareModal.linkLabel")} />
          <button onClick={copyLink} className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-teal-700 px-3 py-2 text-xs font-medium text-white hover:bg-teal-800"><Copy className="h-3.5 w-3.5" />{t("profile.copy")}</button>
        </div>
        <div className="mb-5 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {links.map((link) => (
            <a key={link.label} href={link.href} target={link.href.startsWith("mailto:") ? undefined : "_blank"} rel="noreferrer" className={`inline-flex items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-xs font-medium transition-colors ${link.className}`}>
              <link.icon className="h-4 w-4" />{link.label}
            </a>
          ))}
        </div>
        {"share" in navigator && (
          <button onClick={nativeShare} className="mb-5 inline-flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-900"><Share2 className="h-4 w-4" />{t("shareModal.nativeShare")}</button>
        )}
        <div className="rounded-xl border border-slate-100 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-4">
          <div className="flex items-center justify-between gap-3">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100"><QrCode className="h-4 w-4 text-teal-700 dark:text-teal-300" />{t("shareModal.qrTitle")}</h3>
            {qrCode && <a href={qrCode} download={`qr-${title.slice(0, 40).replace(/[^\w-]+/g, "-") || "document"}.png`} className="inline-flex items-center gap-1.5 rounded-lg bg-white dark:bg-slate-800 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 shadow-sm ring-1 ring-slate-200 dark:ring-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"><Download className="h-3.5 w-3.5" />{t("common.download", "Télécharger")}</a>}
          </div>
          <div className="mt-3 flex justify-center">
            {qrCode ? <img src={qrCode} alt={t("shareModal.qrAlt", { title })} className="h-48 w-48 rounded-lg bg-white dark:bg-slate-800 p-2 shadow-sm" /> : qrError ? <p className="py-8 text-sm text-slate-500 dark:text-slate-400">{t("shareModal.qrError")}</p> : <div className="h-48 w-48 animate-pulse rounded-lg bg-slate-200 dark:bg-slate-700" aria-label={t("shareModal.qrGenerating")} />}
          </div>
        </div>
      </div>
    </div>
  );
}
