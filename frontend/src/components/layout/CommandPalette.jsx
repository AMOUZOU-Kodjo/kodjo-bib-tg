import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  ArrowRight,
  Bell,
  BookOpen,
  Coins,
  FileText,
  Home,
  Info,
  Loader2,
  Mail,
  Search,
  Shield,
  Tag,
  Upload,
  User,
  X
} from "lucide-react";
import { getDocuments } from "../../api/documents";
import { useAuth } from "../../context/AuthContext";

export default function CommandPalette({ open, onClose }) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { t } = useTranslation();
  const [query, setQuery] = useState("");
  const [docs, setDocs] = useState([]);
  const [loading, setLoading] = useState(false);
  const [active, setActive] = useState(0);
  const inputRef = useRef(null);

  const navItems = useMemo(() => {
    const items = [
      { label: t("palette.home"), to: "/", icon: Home },
      { label: t("palette.library"), to: "/documents", icon: BookOpen },
      { label: t("nav.offers"), to: "/offres", icon: Tag },
      { label: t("palette.about"), to: "/a-propos", icon: Info },
      { label: t("palette.contact"), to: "/contact", icon: Mail }
    ];
    if (user) {
      items.splice(2, 0, { label: t("palette.notifications"), to: "/notifications", icon: Bell });
      items.splice(2, 0, { label: t("nav.buyCredits"), to: "/credits", icon: Coins });
      items.splice(2, 0, { label: t("palette.profile"), to: "/profile", icon: User });
      if (user.email_verified) {
        items.splice(2, 0, { label: t("palette.upload"), to: "/upload", icon: Upload });
      }
      if (user.role === "admin") {
        items.push({ label: t("palette.admin"), to: "/admin", icon: Shield });
      }
    }
    return items;
  }, [user, t]);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setDocs([]);
    setActive(0);
    const timer = setTimeout(() => inputRef.current?.focus(), 40);
    return () => clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const term = query.trim();
    if (term.length < 2) {
      setDocs([]);
      setLoading(false);
      return;
    }
    let activeRequest = true;
    setLoading(true);
    const timer = setTimeout(() => {
      getDocuments({ q: term, limit: 6 })
        .then((response) => {
          if (activeRequest) setDocs(response.data.documents || []);
        })
        .catch(() => {
          if (activeRequest) setDocs([]);
        })
        .finally(() => {
          if (activeRequest) setLoading(false);
        });
    }, 250);
    return () => {
      activeRequest = false;
      clearTimeout(timer);
    };
  }, [query, open]);

  const filteredNav = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return navItems;
    return navItems.filter((item) => item.label.toLowerCase().includes(term));
  }, [navItems, query]);

  const results = useMemo(
    () => [
      ...filteredNav.map((item) => ({ type: "nav", ...item })),
      ...docs.map((doc) => ({ type: "doc", ...doc }))
    ],
    [filteredNav, docs]
  );

  useEffect(() => {
    setActive(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [open, onClose]);

  if (!open) return null;

  const goTo = (item) => {
    onClose();
    navigate(item.type === "nav" ? item.to : `/documents/${item.id}`);
  };

  const handleKeyDown = (event) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActive((index) => Math.min(index + 1, results.length - 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((index) => Math.max(index - 1, 0));
    } else if (event.key === "Enter" && results[active]) {
      event.preventDefault();
      goTo(results[active]);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[80] flex items-start justify-center px-3 pt-[12vh] sm:pt-[15vh]"
      role="dialog"
      aria-modal="true"
      aria-label={t("palette.aria")}
    >
      <button
        type="button"
        aria-label={t("palette.close")}
        onClick={onClose}
        className="absolute inset-0 cursor-default bg-slate-950/60 backdrop-blur-sm"
      />

      <div className="relative w-full max-w-xl overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900">
        <div className="flex items-center gap-3 border-b border-slate-100 px-4 dark:border-slate-700">
          <Search className="h-5 w-5 shrink-0 text-slate-500 dark:text-slate-400" />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={t("palette.placeholder")}
            className="h-14 flex-1 bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-500 dark:text-slate-100 dark:placeholder:text-slate-400"
          />
          {loading && <Loader2 className="h-4 w-4 shrink-0 animate-spin text-slate-500 dark:text-slate-400" />}
          <button
            type="button"
            onClick={onClose}
            aria-label={t("common.close")}
            className="rounded-md p-1.5 text-slate-500 dark:text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[60vh] overflow-y-auto p-2">
          {results.length === 0 ? (
            <p className="px-3 py-8 text-center text-sm text-slate-500 dark:text-slate-400">
              {query.trim().length > 0 ? t("palette.noResults") : t("palette.startTyping")}
            </p>
          ) : (
            results.map((item, index) => {
              const Icon = item.type === "nav" ? item.icon : FileText;
              const isActive = index === active;
              return (
                <button
                  key={item.type === "nav" ? item.to : `doc-${item.id}`}
                  type="button"
                  onMouseEnter={() => setActive(index)}
                  onClick={() => goTo(item)}
                  className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm transition-colors ${
                    isActive
                      ? "bg-teal-50 text-teal-800 dark:bg-teal-500/10 dark:text-teal-200"
                      : "text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800"
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="min-w-0 flex-1 truncate">
                    {item.type === "nav" ? item.label : item.title}
                  </span>
                  {item.type === "doc" && (
                    <span className="hidden shrink-0 truncate text-xs text-slate-500 dark:text-slate-400 sm:block">
                      {item.author_name}
                    </span>
                  )}
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 opacity-50" />
                </button>
              );
            })
          )}
        </div>

        <div className="flex items-center justify-between border-t border-slate-100 px-4 py-2 text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
          <span>{t("palette.navigate")}</span>
          <span className="rounded border border-slate-200 px-1.5 py-0.5 dark:border-slate-700">{t("palette.escape")}</span>
        </div>
      </div>
    </div>
  );
}
