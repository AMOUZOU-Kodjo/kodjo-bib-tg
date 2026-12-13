import { useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Home, Shield, CheckCircle2, AlertCircle } from "lucide-react";
import WorkspaceLayout from "./WorkspaceLayout";
import { useAuth } from "../../context/AuthContext";
import { logout } from "../../api/auth";
import { APP_VERSION } from "../../config/version";
import { buildWorkspaceGroups } from "../../config/workspaceNav";
import { SALES_ENABLED } from "../../config/features";

// Coquille commune aux pages de l'espace personnel : la sidebar reste
// visible partout et sert d'unique point d'accès à la navigation.
export default function WorkspacePage({ children }) {
  const { t } = useTranslation();
  const { user, setUser } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const activeId = (() => {
    const p = location.pathname;
    if (p.startsWith("/downloads")) return "downloads";
    if (p.startsWith("/favorites")) return "favorites";
    if (p.startsWith("/mes-achats")) return "purchases";
    if (p.startsWith("/notifications")) return "notifications";
    if (p.startsWith("/credits")) return "credits";
    if (p.startsWith("/vendeur")) return "seller";
    if (p.startsWith("/vendre")) return "sell";
    if (p.startsWith("/upload")) return "upload";
    if (p.startsWith("/admin")) return "admin";
    return null;
  })();

  const handleLogout = async () => {
    await logout();
    setUser(null);
    navigate("/");
  };

  // Chaque page de l'espace s'ouvre en haut du panneau de contenu.
  useEffect(() => {
    const panel = document.getElementById("workspace-panel");
    if (panel) panel.scrollTo({ top: 0 });
  }, [location.pathname]);

  const groups = buildWorkspaceGroups(t, {
    salesEnabled: SALES_ENABLED,
    isAdmin: user?.role === "admin",
    emailVerified: user?.email_verified
  });

  const identity = (
    <div className="flex items-center gap-3 pr-8 lg:pr-0">
      <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-teal-50 text-base font-bold text-teal-800 dark:bg-teal-950/40 dark:text-teal-200">
        {user?.avatar_url ? (
          <img
            src={user.avatar_url}
            alt={t("profile.avatarAlt", { name: user?.display_name || "" })}
            className="h-full w-full object-cover"
          />
        ) : (
          (user?.display_name || user?.email || "?").charAt(0).toUpperCase()
        )}
      </div>
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
          {user?.display_name || t("profile.title")}
        </p>
        <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[11px]">
          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
            <Shield className="h-3 w-3" />
            {user?.role === "admin" ? t("profile.roleAdmin") : t("profile.roleUser")}
          </span>
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-medium ${
              user?.email_verified
                ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"
                : "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300"
            }`}
          >
            {user?.email_verified ? <CheckCircle2 className="h-3 w-3" /> : <AlertCircle className="h-3 w-3" />}
            {user?.email_verified ? t("profile.verified") : t("profile.unverified")}
          </span>
        </div>
        <p className="mt-0.5 truncate text-[11px] text-slate-400 dark:text-slate-500">{user?.email}</p>
      </div>
    </div>
  );

  const identityCompact = (
    <div
      className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-teal-50 text-base font-bold text-teal-800 dark:bg-teal-950/40 dark:text-teal-200"
      title={user?.display_name || user?.email || ""}
    >
      {user?.avatar_url ? (
        <img
          src={user.avatar_url}
          alt={t("profile.avatarAlt", { name: user?.display_name || "" })}
          className="h-full w-full object-cover"
        />
      ) : (
        (user?.display_name || user?.email || "?").charAt(0).toUpperCase()
      )}
    </div>
  );

  return (
    <WorkspaceLayout
      identity={identity}
      identityCompact={identityCompact}
      groups={groups}
      activeId={activeId}
      onLogout={handleLogout}
      version={`v${APP_VERSION}`}
      topLink={{ href: "/", label: t("nav.home"), icon: Home }}
      menuLabel={t("nav.openMenu")}
      closeLabel={t("common.close")}
      logoutLabel={t("nav.logout")}
      header={{}}
    >
      {children}
    </WorkspaceLayout>
  );
}
