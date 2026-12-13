import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import Navbar from "./Navbar";
import CategoryBar from "./CategoryBar";
import Footer from "./Footer";
import CommandPalette from "./CommandPalette";
import WorkspacePage from "./WorkspacePage";
import {
  AUTH_ROUTES,
  FOCUS_ROUTES,
  FOOTERLESS_PREFIXES,
  isWorkspaceRoute,
  matchesPath
} from "../../config/layout";

export default function Layout({ children }) {
  const [commandOpen, setCommandOpen] = useState(false);
  const location = useLocation();
  const isAdmin = location.pathname.startsWith("/admin");
  const isAuth = AUTH_ROUTES.includes(location.pathname);
  const isFocus = FOCUS_ROUTES.includes(location.pathname);
  const isWorkspace = isWorkspaceRoute(location.pathname);
  const isProfile = location.pathname === "/profile";
  const hideNavbar = isAuth || isFocus || isWorkspace;
  const hideFooter =
    isAdmin || isAuth || isWorkspace || matchesPath(location.pathname, FOOTERLESS_PREFIXES);

  useEffect(() => {
    const open = () => setCommandOpen(true);
    window.addEventListener("open-command-palette", open);
    const onKeyDown = (event) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setCommandOpen((open) => !open);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("open-command-palette", open);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  return (
    <div
      className={`flex w-full flex-col overflow-x-clip bg-white text-slate-900 transition-colors dark:bg-slate-900 dark:text-slate-100 ${
        isAuth || isWorkspace ? "h-[100dvh] overflow-hidden" : "min-h-screen"
      }`}
    >
      {!hideNavbar && <Navbar />}
      {isAuth || isWorkspace ? (
        <main className="flex h-full min-h-0 w-full flex-1">
          {isWorkspace && !isProfile ? <WorkspacePage>{children}</WorkspacePage> : children}
        </main>
      ) : (
        <main
          className={`min-h-screen w-full flex-1 ${
            hideNavbar ? "" : "pt-[65px] sm:pt-[69px] lg:pt-[65px]"
          }`}
        >
          {!isAdmin && <CategoryBar />}
          <div className={isAdmin ? "w-full" : "mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8"}>
            {children}
          </div>
        </main>
      )}
      {!hideFooter && <Footer />}
      <CommandPalette open={commandOpen} onClose={() => setCommandOpen(false)} />
    </div>
  );
}
