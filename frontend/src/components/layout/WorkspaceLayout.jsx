import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Menu, X, LogOut, Moon, Sun, ChevronLeft, ChevronRight } from "lucide-react";
import NotificationBell from "../notifications/NotificationBell";
import { useTheme } from "../../context/ThemeContext";

function SidebarPanel({ identity, identityCompact, groups, activeId, onSelect, onLogout, version, topLink, topLinks = [], footerAction, footerActionCollapsed, onClose, closeLabel, logoutLabel, collapsed = false, onToggleCollapse, collapseLabel, expandLabel }) {
  const navItemClass = (active) =>
    `relative flex w-full items-center rounded-lg text-left text-sm font-medium transition-colors ${
      collapsed ? "justify-center px-2 py-2.5" : "gap-2.5 px-3 py-2"
    } ${
      active
        ? "bg-teal-50 text-teal-800 dark:bg-teal-950/40 dark:text-teal-200"
        : "text-slate-600 hover:bg-slate-50 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-100"
    }`;

  const collapseButton = onToggleCollapse ? (
    <button
      type="button"
      onClick={onToggleCollapse}
      aria-expanded={!collapsed}
      aria-label={collapsed ? expandLabel : collapseLabel}
      title={collapsed ? expandLabel : collapseLabel}
      className={
        collapsed
          ? "inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition-colors hover:bg-slate-50 hover:text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400 dark:hover:bg-slate-700"
          : "mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-slate-500 transition-colors hover:bg-slate-50 hover:text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400 dark:hover:bg-slate-700"
      }
    >
      {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
      {!collapsed && <span>{collapseLabel}</span>}
    </button>
  ) : null;

  return (
    <div className="flex h-full min-h-0 flex-col bg-white dark:bg-slate-900">
      <div className={`relative border-b border-slate-200/70 dark:border-slate-800 ${collapsed ? "px-2 py-3" : "p-4"}`}>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label={closeLabel}
            className="absolute right-2 top-2 inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-700 lg:hidden dark:text-slate-400 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        )}
        {collapsed ? (
          <div className="flex flex-col items-center gap-2.5">
            {identityCompact}
            {collapseButton}
          </div>
        ) : (
          <>
            {identity}
            {collapseButton}
          </>
        )}
      </div>

      <nav className={`scrollbar-subtle min-h-0 flex-1 overflow-y-auto px-2 py-3 ${collapsed ? "space-y-1" : "space-y-4"}`} aria-label="Navigation">
        {[...(topLink ? [topLink] : []), ...topLinks].map((link) => (
          <Link
            key={`${link.href}-${link.label}`}
            to={link.href}
            onClick={onClose}
            title={collapsed ? link.label : undefined}
            className={navItemClass(false)}
          >
            <link.icon className="h-4 w-4 shrink-0" />
            <span className={collapsed ? "sr-only" : "min-w-0 flex-1 truncate"}>{link.label}</span>
          </Link>
        ))}
        {groups.map((group, groupIndex) => (
          <div key={group.title}>
            {collapsed ? (
              <div
                className={`mx-auto mb-2 h-px w-8 rounded-full bg-slate-200 dark:bg-slate-700 ${groupIndex === 0 ? "mt-0" : "mt-3"}`}
                aria-hidden="true"
              />
            ) : (
              <p className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400 dark:text-slate-500">
                {group.title}
              </p>
            )}
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const active = activeId === item.id;
                const className = navItemClass(active);
                const hasBadge = typeof item.badge === "number" && item.badge > 0;
                const tooltip = collapsed
                  ? `${item.label}${hasBadge ? ` (${item.badge})` : ""}`
                  : undefined;
                const inner = (
                  <>
                    {active && (
                      <span className="absolute left-0 top-1/2 h-5 w-1 -translate-y-1/2 rounded-r-full bg-teal-600 dark:bg-teal-400" />
                    )}
                    <span className="relative shrink-0">
                      <item.icon className="h-4 w-4" />
                      {collapsed && hasBadge && (
                        <span
                          className="absolute -right-1.5 -top-1.5 h-2 w-2 rounded-full bg-teal-600 ring-2 ring-white dark:bg-teal-400 dark:ring-slate-900"
                          aria-hidden="true"
                        />
                      )}
                    </span>
                    {!collapsed && <span className="min-w-0 flex-1 truncate">{item.label}</span>}
                    {!collapsed && hasBadge && (
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[11px] font-bold leading-none ${
                          active
                            ? "bg-teal-700 text-white dark:bg-teal-500 dark:text-teal-950"
                            : "bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300"
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </>
                );
                return item.href ? (
                  <Link key={item.id} to={item.href} onClick={onClose} title={tooltip} className={className}>
                    {inner}
                  </Link>
                ) : (
                  <button key={item.id} type="button" onClick={() => onSelect(item.id)} title={tooltip} className={className}>
                    {inner}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className={`border-t border-slate-200/70 dark:border-slate-800 ${collapsed ? "p-2" : "p-3"}`}>
        <div className={collapsed ? "flex flex-col items-center gap-1.5" : "flex items-center gap-1.5"}>
          <button
            type="button"
            onClick={onLogout}
            title={logoutLabel}
            className={`inline-flex items-center rounded-lg text-sm font-medium text-slate-600 transition-colors hover:bg-red-50 hover:text-red-600 dark:text-slate-300 dark:hover:bg-red-950/30 dark:hover:text-red-300 ${
              collapsed ? "h-9 w-9 justify-center" : "min-w-0 flex-1 gap-2.5 px-3 py-2"
            }`}
          >
            <LogOut className="h-4 w-4 shrink-0" />
            {!collapsed && <span className="truncate">{logoutLabel}</span>}
          </button>
          {collapsed ? footerActionCollapsed || footerAction : footerAction}
        </div>
        {version && !collapsed && <p className="mt-2 px-3 text-[11px] text-slate-400 dark:text-slate-500">{version}</p>}
      </div>
    </div>
  );
}

export default function WorkspaceLayout({
  identity,
  identityCompact,
  groups,
  activeId,
  onSelect,
  onLogout,
  version,
  topLink,
  topLinks = [],
  header = {},
  children,
  menuLabel = "Menu",
  closeLabel = "Fermer",
  logoutLabel = "Déconnexion"
}) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return window.localStorage.getItem("workspace-sidebar-collapsed") === "1";
    } catch {
      return false;
    }
  });
  const { t } = useTranslation();
  const { theme, toggleTheme } = useTheme();

  const toggleCollapsed = () => {
    setCollapsed((current) => {
      const next = !current;
      try {
        window.localStorage.setItem("workspace-sidebar-collapsed", next ? "1" : "0");
      } catch {
        /* stockage indisponible */
      }
      return next;
    });
  };

  const themeToggle = (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={theme === "dark" ? t("common.activateLightTheme") : t("common.activateDarkTheme")}
      title={theme === "dark" ? t("common.lightTheme") : t("common.darkTheme")}
      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
    >
      {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
    </button>
  );

  useEffect(() => {
    if (!drawerOpen) return undefined;
    const onKeyDown = (event) => {
      if (event.key === "Escape") setDrawerOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [drawerOpen]);

  const handleSelect = (id) => {
    setDrawerOpen(false);
    onSelect?.(id);
    const panel = document.getElementById("workspace-panel");
    if (panel) panel.scrollTo({ top: 0, behavior: "smooth" });
  };

  const sidebarProps = {
    identity,
    groups,
    activeId,
    onSelect: handleSelect,
    onLogout,
    version,
    topLink,
    topLinks,
    footerAction: <NotificationBell openUp />,
    footerActionCollapsed: <NotificationBell openUp align="left" />,
    logoutLabel
  };

  const hasHeader = Boolean(header?.eyebrow || header?.title || header?.description || header?.actions);

  return (
    <div className="flex h-full w-full overflow-hidden bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100">
      <aside className={`hidden shrink-0 transition-[width] duration-200 ease-out lg:block ${collapsed ? "w-[76px]" : "w-64"}`}>
        <SidebarPanel
          {...sidebarProps}
          identityCompact={identityCompact}
          collapsed={collapsed}
          onToggleCollapse={toggleCollapsed}
          collapseLabel={t("common.collapseSidebar")}
          expandLabel={t("common.expandSidebar")}
        />
      </aside>

      {drawerOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/40 backdrop-blur-sm lg:hidden"
          onClick={() => setDrawerOpen(false)}
          aria-hidden="true"
        />
      )}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-[280px] max-w-[85vw] border-r border-slate-200/60 bg-white shadow-xl transition-transform duration-300 ease-out lg:hidden dark:border-slate-800 dark:bg-slate-900 ${
          drawerOpen ? "translate-x-0" : "-translate-x-full"
        }`}
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
        aria-hidden={!drawerOpen}
      >
        <SidebarPanel {...sidebarProps} onClose={() => setDrawerOpen(false)} closeLabel={closeLabel} />
      </aside>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col p-2">
        <div id="workspace-panel" className="scrollbar-subtle min-h-0 flex-1 overflow-y-auto rounded-2xl bg-[#F5F5F5] ring-1 ring-slate-200 dark:bg-slate-950 dark:ring-slate-800">
          <header
            className={
              hasHeader
                ? "sticky top-0 z-30 border-b border-slate-200/70 bg-[#F5F5F5]/85 px-4 py-3 backdrop-blur-md dark:border-slate-800 dark:bg-slate-950/85 sm:px-6"
                : "sticky top-0 z-30 border-b border-slate-200/70 bg-[#F5F5F5]/85 px-3 py-2 backdrop-blur-md lg:hidden dark:border-slate-800 dark:bg-slate-950/85"
            }
          >
            {hasHeader ? (
              <div className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setDrawerOpen(true)}
                    aria-label={menuLabel}
                    className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 lg:hidden dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                  >
                    <Menu className="h-4 w-4" />
                  </button>
                  <div className="min-w-0">
                    {header.eyebrow && (
                      <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-teal-700 dark:text-teal-300">
                        {header.eyebrow}
                      </p>
                    )}
                    {header.title && (
                      <h1 className="truncate text-lg font-bold leading-tight text-slate-900 dark:text-slate-100 sm:text-xl">
                        {header.title}
                      </h1>
                    )}
                    {header.description && (
                      <p className="hidden truncate text-xs text-slate-500 dark:text-slate-400 sm:block">
                        {header.description}
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {header.actions}
                  {themeToggle}
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setDrawerOpen(true)}
                  aria-label={menuLabel}
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                >
                  <Menu className="h-4 w-4" />
                </button>
                <span className="ml-auto">{themeToggle}</span>
              </div>
            )}
          </header>
          <div className="p-4 sm:p-6">{children}</div>
        </div>
      </div>
    </div>
  );
}
