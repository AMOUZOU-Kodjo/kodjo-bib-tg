import { createContext, useContext, useEffect, useMemo } from "react";

const STORAGE_KEY = "theme";

export const ThemeContext = createContext(null);

export const useTheme = () => {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error("useTheme doit être utilisé dans un ThemeProvider");
  }
  return context;
};

export const ThemeProvider = ({ children }) => {
  // Mode sombre temporairement désactivé : on force le thème clair.
  const theme = "light";

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute("data-theme", "light");
    root.style.colorScheme = "light";
    root.classList.remove("dark");
    try {
      window.localStorage.setItem(STORAGE_KEY, "light");
    } catch {
      /* stockage indisponible */
    }
  }, []);

  const value = useMemo(
    () => ({
      theme,
      setTheme: () => {},
      toggleTheme: () => {},
    }),
    [theme]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
};
