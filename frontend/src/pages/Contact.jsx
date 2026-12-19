import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  ChevronRight, Mail, Send, CheckCircle, Clock, ShieldCheck, FileText,
  LifeBuoy, Flag, Lock, ArrowRight, AlertCircle
} from "lucide-react";
import toast from "react-hot-toast";
import { useAuth } from "../context/AuthContext";
import { useSiteSettings } from "../context/SiteSettingsContext";
import { sendSupportMessage } from "../api/contact";
import useSeo from "../hooks/useSeo";
import { FieldError, PageBackLink, SpamProtection, useSpamProtection } from "../components/ui";
import { applyServerFieldErrors, isEmail } from "../utils/validation";

const initialForm = { name: "", email: "", subject: "", message: "" };

const inputClass =
  "w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/70 px-4 py-3 text-base text-slate-900 dark:text-slate-100 placeholder-slate-500 dark:placeholder-slate-400 transition focus:border-transparent focus:bg-white dark:focus:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-600 sm:text-sm";
const labelClass = "mb-1.5 block text-xs font-semibold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400";

export default function Contact() {
  const { user } = useAuth();
  const { contactEmail, siteName } = useSiteSettings();
  const { t } = useTranslation();
  useSeo({ title: t("contact.seoTitle"), description: t("contact.seoDesc"), url: `${window.location.origin}/contact` });
  const [form, setForm] = useState(initialForm);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const spamGuard = useSpamProtection();

  const topics = [
    { key: "support", label: t("contact.topics.support"), icon: LifeBuoy },
    { key: "report", label: t("contact.topics.report"), icon: Flag },
    { key: "data", label: t("contact.topics.data"), icon: Lock }
  ];

  useEffect(() => {
    if (!user) return;
    setForm((f) => ({
      ...f,
      name: f.name || user.display_name || "",
      email: f.email || user.email || ""
    }));
  }, [user]);

  const update = (field) => (e) => {
    setError("");
    setFieldErrors((x) => ({ ...x, [field]: "" }));
    setForm((f) => ({ ...f, [field]: e.target.value }));
  };

  const chooseTopic = (label) => {
    setError("");
    setFieldErrors((x) => ({ ...x, subject: "" }));
    setForm((f) => ({ ...f, subject: label }));
  };

  const submit = async (e) => {
    e.preventDefault();
    const nextErrors = {};
    if (!form.name.trim()) nextErrors.name = t("contact.nameRequired");
    else if (form.name.trim().length > 80) nextErrors.name = t("contact.nameTooLong");
    if (!form.email.trim()) nextErrors.email = t("contact.emailRequired");
    else if (!isEmail(form.email)) nextErrors.email = t("common.invalidEmail");
    if (!form.subject.trim()) nextErrors.subject = t("contact.subjectRequired");
    else if (form.subject.trim().length > 150) nextErrors.subject = t("contact.subjectTooLong");
    if (!form.message.trim()) nextErrors.message = t("contact.messageRequired");
    else if (form.message.trim().length > 3000) nextErrors.message = t("contact.messageTooLong");
    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      setError("");
      return;
    }
    setSending(true);
    setError("");
    try {
      await sendSupportMessage({
        name: form.name.trim(),
        email: form.email.trim(),
        subject: form.subject.trim(),
        message: form.message.trim(),
        ...spamGuard.spam
      });
      setSent(true);
      toast.success(t("contact.sentToast"));
    } catch (err) {
      if (!applyServerFieldErrors(err, setFieldErrors)) {
        const message = err.response?.data?.error?.message || t("contact.sendError");
        setError(message);
        toast.error(message);
      }
      spamGuard.reset();
    } finally {
      setSending(false);
    }
  };

  const reset = () => {
    setForm({
      ...initialForm,
      name: user?.display_name || "",
      email: user?.email || ""
    });
    setError("");
    setFieldErrors({});
    setSent(false);
    spamGuard.reset();
  };

  return (
    <div className="font-ui max-w-6xl mx-auto">
      <PageBackLink to="/" className="mb-3 sm:hidden" />
      <nav className="mb-5 hidden flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 sm:flex sm:text-sm">
        <Link to="/" className="inline-flex min-h-11 items-center py-1 hover:text-teal-700 dark:hover:text-teal-300">{t("contact.breadcrumbHome")}</Link>
        <ChevronRight className="w-4 h-4" />
        <span className="text-slate-900 dark:text-slate-100">{t("contact.breadcrumb")}</span>
      </nav>

      <section className="relative overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-br from-slate-950 via-teal-950 to-emerald-950 shadow-2xl sm:rounded-[28px]">
        <div className="absolute inset-0 contact-grid-bg" />
        <div className="absolute -top-32 -right-24 h-80 w-80 rounded-full bg-teal-500/20 blur-3xl" />
        <div className="absolute -bottom-32 -left-20 h-72 w-72 rounded-full bg-emerald-400/10 blur-3xl" />

        <div className="relative grid grid-cols-1 lg:grid-cols-[1fr_1.02fr]">
          <div className="flex flex-col p-4 sm:p-10 lg:p-12">
            <span className="inline-flex w-fit items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3.5 py-1.5 text-xs font-semibold uppercase tracking-[0.18em] text-teal-200 backdrop-blur">
              <span className="h-1.5 w-1.5 rounded-full bg-teal-300" />
              {t("contact.badge")}
            </span>

            <h1 className="font-display mt-4 text-2xl font-semibold leading-tight text-white sm:mt-5 sm:text-4xl lg:text-[42px]">
              {t("contact.title")}<br />
              <span className="text-teal-300">{t("contact.titleAccent")}</span>
            </h1>
            <p className="mt-4 max-w-lg text-sm sm:text-base leading-relaxed text-slate-300">
              {t("contact.desc")}
            </p>

            <ul className="mt-8 space-y-4 text-sm">
              {contactEmail && (
                <li className="flex items-start gap-3">
                  <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/10 ring-1 ring-white/10">
                    <Mail className="h-4 w-4 text-teal-300" />
                  </span>
                  <div className="min-w-0">
                    <p className="font-semibold text-white">{t("contact.byEmail")}</p>
                    <a href={`mailto:${contactEmail}`} className="inline-flex min-h-11 items-center break-all py-1 text-teal-200 hover:text-teal-100 hover:underline">
                      {contactEmail}
                    </a>
                  </div>
                </li>
              )}
              <li className="flex items-start gap-3">
                <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/10 ring-1 ring-white/10">
                  <Clock className="h-4 w-4 text-teal-300" />
                </span>
                <div>
                  <p className="font-semibold text-white">{t("contact.delay")}</p>
                  <p className="text-slate-300">{t("contact.delayValue")}</p>
                </div>
              </li>
              <li className="flex items-start gap-3">
                <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/10 ring-1 ring-white/10">
                  <ShieldCheck className="h-4 w-4 text-teal-300" />
                </span>
                <div>
                  <p className="font-semibold text-white">{t("contact.confidentiality")}</p>
                  <p className="text-slate-300">{t("contact.confidentialityValue")}</p>
                </div>
              </li>
            </ul>

            <div className="mt-auto pt-10">
              <p className="text-xs uppercase tracking-[0.18em] text-slate-400">{t("contact.signoff")}</p>
              <p className="font-signature mt-1 text-3xl sm:text-4xl text-teal-200">{t("contact.team", { site: siteName })}</p>
              <p className="mt-1 text-xs text-slate-400">{t("contact.platform")}</p>
            </div>
          </div>

          <div className="p-3 sm:p-6 lg:p-8">
            <div className="rounded-2xl bg-white dark:bg-slate-800 p-5 shadow-2xl ring-1 ring-black/5 sm:p-8">
              {sent ? (
                <div className="text-center py-8">
                  <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-teal-50 dark:bg-teal-950/40 ring-8 ring-teal-50/50">
                    <CheckCircle className="h-8 w-8 text-teal-700 dark:text-teal-300" />
                  </div>
                  <h2 className="font-display text-2xl font-semibold text-slate-900 dark:text-slate-100">{t("contact.sentTitle")}</h2>
                  <p className="mx-auto mt-3 max-w-sm text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                    {t("contact.sentDesc")}
                  </p>
                  <p className="font-signature mt-6 text-3xl text-teal-700 dark:text-teal-300">{t("contact.team", { site: siteName })}</p>
                  <button
                    onClick={reset}
                    className="mt-6 inline-flex items-center gap-2 rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-teal-800"
                  >
                    <Send className="h-4 w-4" />
                    {t("contact.sendAnother")}
                  </button>
                </div>
              ) : (
                <>
                  <div className="mb-6 flex items-start justify-between gap-3">
                    <div>
                      <h2 className="font-display text-2xl font-semibold text-slate-900 dark:text-slate-100">{t("contact.formTitle")}</h2>
                      <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t("contact.formRequired")}</p>
                    </div>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 dark:bg-emerald-950/40 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                      <Lock className="h-3 w-3" />
                      {t("contact.secure")}
                    </span>
                  </div>

                  <form onSubmit={submit} className="space-y-4" noValidate>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label htmlFor="contact-name" className={labelClass}>{t("contact.name")}</label>
                        <input
                          id="contact-name"
                          value={form.name}
                          onChange={update("name")}
                          maxLength={80}
                          autoComplete="name"
                          aria-invalid={Boolean(fieldErrors.name)}
                          aria-describedby={fieldErrors.name ? "contact-name-error" : undefined}
                          className={inputClass}
                          placeholder={t("contact.namePlaceholder")}
                          required
                        />
                        <FieldError id="contact-name-error" message={fieldErrors.name} />
                      </div>
                      <div>
                        <label htmlFor="contact-email" className={labelClass}>{t("contact.email")}</label>
                        <input
                          id="contact-email"
                          type="email"
                          value={form.email}
                          onChange={update("email")}
                          maxLength={160}
                          autoComplete="email"
                          aria-invalid={Boolean(fieldErrors.email)}
                          aria-describedby={fieldErrors.email ? "contact-email-error" : undefined}
                          className={inputClass}
                          placeholder={t("contact.emailPlaceholder")}
                          required
                        />
                        <FieldError id="contact-email-error" message={fieldErrors.email} />
                      </div>
                    </div>

                    <div>
                      <span className={labelClass}>{t("contact.topic")}</span>
                      <div className="flex flex-wrap gap-2">
                        {topics.map(({ label, icon: Icon }) => {
                          const active = form.subject === label;
                          return (
                            <button
                              key={label}
                              type="button"
                              onClick={() => chooseTopic(label)}
                              className={`inline-flex min-h-11 items-center gap-1.5 rounded-full border px-4 py-2 text-sm font-medium transition ${
                                active
                                  ? "border-teal-700 bg-teal-700 text-white shadow-sm"
                                  : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:border-teal-300 hover:text-teal-700 dark:hover:text-teal-300"
                              }`}
                            >
                              <Icon className="h-3.5 w-3.5" />
                              {label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <label htmlFor="contact-subject" className={labelClass}>{t("contact.subject")}</label>
                      <input
                        id="contact-subject"
                        value={form.subject}
                        onChange={update("subject")}
                        maxLength={150}
                        aria-invalid={Boolean(fieldErrors.subject)}
                        aria-describedby={fieldErrors.subject ? "contact-subject-error" : undefined}
                        className={inputClass}
                        placeholder={t("contact.subjectPlaceholder")}
                        required
                      />
                      <FieldError id="contact-subject-error" message={fieldErrors.subject} />
                    </div>

                    <div>
                      <label htmlFor="contact-message" className={labelClass}>{t("contact.message")}</label>
                      <textarea
                        id="contact-message"
                        value={form.message}
                        onChange={update("message")}
                        rows={6}
                        maxLength={3000}
                        aria-invalid={Boolean(fieldErrors.message)}
                        aria-describedby={fieldErrors.message ? "contact-message-error" : undefined}
                        className={`${inputClass} resize-y`}
                        placeholder={t("contact.messagePlaceholder")}
                        required
                      />
                      <FieldError id="contact-message-error" message={fieldErrors.message} />
                      <p className="mt-1 text-right text-xs text-slate-500 dark:text-slate-400">{form.message.length}/3000</p>
                    </div>

                    {error && (
                      <div className="flex items-start gap-2 rounded-xl border border-red-100 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-3.5 py-3 text-sm text-red-700 dark:text-red-300">
                        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                        <span>{error}</span>
                      </div>
                    )}

                    <SpamProtection {...spamGuard.spamProps} />

                    <button
                      type="submit"
                      disabled={sending}
                      className="group flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-teal-700 to-emerald-700 px-6 py-3.5 text-sm font-semibold text-white shadow-lg shadow-teal-900/20 transition hover:from-teal-800 hover:to-emerald-800 disabled:opacity-50"
                    >
                      <Send className="h-4 w-4 transition-transform group-hover:-translate-y-0.5" />
                      {sending ? t("contact.sending") : t("contact.send")}
                    </button>

                    <p className="text-center text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                      {t("contact.privacyNote")}{" "}
                      <Link to="/confidentialite" className="font-medium text-teal-700 dark:text-teal-300 hover:underline">
                        {t("contact.privacyLink")}
                      </Link>.
                    </p>
                  </form>
                </>
              )}
            </div>
          </div>
        </div>
      </section>

      <section className="mt-6 grid grid-cols-1 md:grid-cols-3 gap-4">
        <Link to="/documents" className="group rounded-2xl border border-slate-100 dark:border-slate-700 bg-white dark:bg-slate-800 p-5 shadow-sm transition hover:border-teal-200 dark:hover:border-teal-800 hover:shadow-md">
          <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 dark:bg-teal-950/40">
            <FileText className="h-5 w-5 text-teal-700 dark:text-teal-300" />
          </div>
          <h2 className="font-semibold text-slate-900 dark:text-slate-100">{t("contact.cardAuthorTitle")}</h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {t("contact.cardAuthorDesc")}
          </p>
          <span className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-teal-700 dark:text-teal-300">
            {t("contact.cardAuthorCta")} <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
          </span>
        </Link>

        <Link to="/confidentialite" className="group rounded-2xl border border-slate-100 dark:border-slate-700 bg-white dark:bg-slate-800 p-5 shadow-sm transition hover:border-teal-200 dark:hover:border-teal-800 hover:shadow-md">
          <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 dark:bg-emerald-950/40">
            <ShieldCheck className="h-5 w-5 text-emerald-700 dark:text-emerald-300" />
          </div>
          <h2 className="font-semibold text-slate-900 dark:text-slate-100">{t("contact.cardDataTitle")}</h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {t("contact.cardDataDesc")}
          </p>
          <span className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-teal-700 dark:text-teal-300">
            {t("contact.cardDataCta")} <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
          </span>
        </Link>

        <Link to="/cgu" className="group rounded-2xl border border-slate-100 dark:border-slate-700 bg-white dark:bg-slate-800 p-5 shadow-sm transition hover:border-teal-200 dark:hover:border-teal-800 hover:shadow-md">
          <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-800">
            <FileText className="h-5 w-5 text-slate-700 dark:text-slate-300" />
          </div>
          <h2 className="font-semibold text-slate-900 dark:text-slate-100">{t("contact.cardRulesTitle")}</h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {t("contact.cardRulesDesc")}
          </p>
          <span className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-teal-700 dark:text-teal-300">
            {t("contact.cardRulesCta")} <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
          </span>
        </Link>
      </section>
    </div>
  );
}
