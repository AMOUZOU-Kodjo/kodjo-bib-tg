import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Send } from "lucide-react";
import { FieldError, SpamProtection, useSpamProtection } from "../ui";
import { applyServerFieldErrors } from "../../utils/validation";

export default function CommentForm({ onSubmit }) {
  const { t } = useTranslation();
  const [content, setContent] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const spamGuard = useSpamProtection();

  const submit = async (e) => {
    e.preventDefault();
    const nextErrors = {};
    if (!content.trim()) nextErrors.content = t("comments.contentRequired");
    else if (content.trim().length > 1000) nextErrors.content = t("comments.contentTooLong");
    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;
    setSubmitting(true);
    try {
      await onSubmit(content.trim(), spamGuard.spam);
      setContent("");
      setFieldErrors({});
      spamGuard.reset();
    } catch (err) {
      if (!applyServerFieldErrors(err, setFieldErrors)) {
        setFieldErrors({ content: err.response?.data?.error?.message || t("comments.publishError") });
      }
      spamGuard.reset();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={submit} className="mb-6" noValidate>
      <label htmlFor="new-comment" className="sr-only">{t("comments.yourComment")}</label>
      <textarea
        id="new-comment"
        value={content}
        onChange={(e) => {
          setContent(e.target.value);
          setFieldErrors((x) => ({ ...x, content: "" }));
        }}
        rows={3}
        maxLength={1000}
        placeholder={t("comments.placeholder")}
        aria-invalid={Boolean(fieldErrors.content)}
        aria-describedby={fieldErrors.content ? "new-comment-error" : undefined}
        className="w-full resize-y rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-3 text-base focus:border-transparent focus:outline-none focus:ring-2 focus:ring-teal-600 sm:px-4 sm:text-sm"
      />
      <FieldError id="new-comment-error" message={fieldErrors.content} />
      <SpamProtection {...spamGuard.spamProps} />
      <div className="mt-2 flex items-center justify-between gap-3">
        <span className="shrink-0 text-xs text-slate-500 dark:text-slate-400">{content.length}/1000</span>
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-teal-800 disabled:opacity-40"
        >
          <Send className="w-4 h-4" />
          {submitting ? t("comments.sending") : t("comments.publish")}
        </button>
      </div>
    </form>
  );
}
