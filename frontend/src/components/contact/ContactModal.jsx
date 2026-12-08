import { useEffect, useState } from "react";
import { X, Mail, Send } from "lucide-react";
import { useTranslation } from "react-i18next";
import toast from "react-hot-toast";
import { contactAuthor } from "../../api/documents";
import useDialog from "../../hooks/useDialog";
import { FieldError, SpamProtection, useSpamProtection } from "../ui";
import { applyServerFieldErrors } from "../../utils/validation";

export default function ContactModal({ open, onClose, documentId, documentTitle, authorName }) {
  const { t } = useTranslation();
  const dialogRef = useDialog(onClose, open);
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const spamGuard = useSpamProtection();

  useEffect(() => {
    if (!open) return;
    setSubject(t("contactModal.aboutSubject", { title: documentTitle }));
    setMessage("");
    setFieldErrors({});
    spamGuard.reset();
  }, [open, documentTitle, t]);

  if (!open) return null;

  const submit = async (e) => {
    e.preventDefault();
    const nextErrors = {};
    if (!subject.trim()) nextErrors.subject = t("contactModal.subjectRequired");
    else if (subject.trim().length > 150) nextErrors.subject = t("contactModal.subjectTooLong");
    if (!message.trim()) nextErrors.message = t("contactModal.messageRequired");
    else if (message.trim().length > 2000) nextErrors.message = t("contactModal.messageTooLong");
    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;
    setSending(true);
    try {
      await contactAuthor(documentId, { subject: subject.trim(), message: message.trim(), ...spamGuard.spam });
      toast.success(t("contactModal.sent"));
      onClose();
    } catch (err) {
      if (!applyServerFieldErrors(err, setFieldErrors)) {
        toast.error(err.response?.data?.error?.message || t("contactModal.sendError"));
      }
      spamGuard.reset();
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={onClose} />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="contact-modal-title"
        tabIndex={-1}
        className="relative w-full sm:max-w-lg bg-white dark:bg-slate-800 rounded-t-2xl sm:rounded-2xl shadow-2xl p-5 sm:p-7 max-h-[90dvh] overflow-y-auto focus:outline-none"
      >
        <div className="flex items-start justify-between gap-3 mb-5">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-teal-50 dark:bg-teal-950/40">
              <Mail className="w-5 h-5 text-teal-700 dark:text-teal-300" />
            </div>
            <div className="min-w-0">
              <h2 id="contact-modal-title" className="text-lg font-bold text-slate-900 dark:text-slate-100">{t("contactModal.title")}</h2>
              <p className="truncate text-sm text-slate-500 dark:text-slate-400">{authorName}</p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors" aria-label={t("common.close")}>
            <X className="w-5 h-5" />
          </button>
        </div>
        <p className="text-sm text-slate-600 dark:text-slate-400 mb-5">{t("contactModal.privacy")}</p>
        <form onSubmit={submit} className="space-y-4" noValidate>
          <div>
            <label htmlFor="contact-subject" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t("contactModal.subject")}</label>
            <input id="contact-subject" value={subject} onChange={(e) => { setSubject(e.target.value); setFieldErrors((x) => ({ ...x, subject: "" })); }} aria-invalid={Boolean(fieldErrors.subject)} aria-describedby={fieldErrors.subject ? "contact-modal-subject-error" : undefined} className="w-full px-4 py-2.5 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600 focus:border-transparent" maxLength={150} required />
            <FieldError id="contact-modal-subject-error" message={fieldErrors.subject} />
          </div>
          <div>
            <label htmlFor="contact-message" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t("contactModal.message")}</label>
            <textarea id="contact-message" value={message} onChange={(e) => { setMessage(e.target.value); setFieldErrors((x) => ({ ...x, message: "" })); }} rows={5} aria-invalid={Boolean(fieldErrors.message)} aria-describedby={fieldErrors.message ? "contact-modal-message-error" : undefined} className="w-full px-4 py-2.5 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600 focus:border-transparent resize-y" placeholder={t("contactModal.placeholder")} maxLength={2000} required />
            <FieldError id="contact-modal-message-error" message={fieldErrors.message} />
          </div>
          <SpamProtection {...spamGuard.spamProps} />
          <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:items-center sm:justify-end">
            <button type="button" onClick={onClose} className="w-full rounded-lg bg-slate-100 dark:bg-slate-800 px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-300 transition-colors hover:bg-slate-200 dark:hover:bg-slate-700 sm:w-auto">{t("common.cancel")}</button>
            <button type="submit" disabled={sending} className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-teal-800 disabled:opacity-50 sm:w-auto">
              <Send className="w-4 h-4" />
              {sending ? t("contactModal.sending") : t("contactModal.send")}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
