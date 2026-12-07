import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App.jsx";
import ErrorBoundary from "./components/ErrorBoundary.jsx";
import "./fonts.css";
import "./index.css";
import "./i18n";
import i18n, { ensureLocale } from "./i18n";
import { AuthProvider } from "./context/AuthContext.jsx";
import { QuickPreviewProvider } from "./context/QuickPreviewContext.jsx";
import { SiteSettingsProvider } from "./context/SiteSettingsContext.jsx";
import { ThemeProvider } from "./context/ThemeContext.jsx";
import { LiveUpdatesProvider } from "./context/LiveUpdatesContext.jsx";
import { ConfirmProvider } from "./context/ConfirmContext.jsx";
import { Toaster } from "react-hot-toast";

function renderApp() {
  ReactDOM.createRoot(document.getElementById("root")).render(
    <React.StrictMode>
      <ErrorBoundary>
        <BrowserRouter>
          <ConfirmProvider>
            <LiveUpdatesProvider>
              <SiteSettingsProvider>
                <ThemeProvider>
                  <AuthProvider>
                    <QuickPreviewProvider>
                      <App />
                    </QuickPreviewProvider>
                  </AuthProvider>
                </ThemeProvider>
              </SiteSettingsProvider>
            </LiveUpdatesProvider>
            <Toaster />
          </ConfirmProvider>
        </BrowserRouter>
      </ErrorBoundary>
    </React.StrictMode>
  );
}

/*
 * Le français est déjà embarqué ; pour l'anglais, on charge le dictionnaire
 * avant le premier rendu afin d'éviter un flash en français.
 *
 * On ne peut pas se fier à `i18n.resolvedLanguage` : à l'initialisation, seul
 * le français est chargé, donc i18next le retient même si le visiteur préfère
 * l'anglais. On applique donc nous-mêmes l'ordre de détection configuré
 * (localStorage puis navigateur) avant de rendre l'application.
 */
function preferredLanguage() {
  try {
    const stored = localStorage.getItem("lang");
    if (stored) return stored;
  } catch {
    /* localStorage indisponible : on retombe sur le navigateur */
  }
  return navigator.languages?.[0] || navigator.language || "fr";
}

const preferred = preferredLanguage();

ensureLocale(preferred)
  .then(() => i18n.changeLanguage(preferred))
  .catch(() => {})
  .finally(renderApp);

if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  });
}
