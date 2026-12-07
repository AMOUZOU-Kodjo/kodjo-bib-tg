import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App.jsx";
import ErrorBoundary from "./components/ErrorBoundary.jsx";
import "./fonts.css";
import "./index.css";
import "./i18n";
import { AuthProvider } from "./context/AuthContext.jsx";
import { QuickPreviewProvider } from "./context/QuickPreviewContext.jsx";
import { SiteSettingsProvider } from "./context/SiteSettingsContext.jsx";
import { ThemeProvider } from "./context/ThemeContext.jsx";
import { LiveUpdatesProvider } from "./context/LiveUpdatesContext.jsx";
import { ConfirmProvider } from "./context/ConfirmContext.jsx";
import { Toaster } from "react-hot-toast";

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

if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  });
}
