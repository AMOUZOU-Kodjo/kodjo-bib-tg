import { createContext, lazy, Suspense, useCallback, useContext, useState } from "react";

const QuickPreviewModal = lazy(() => import("../components/documents/QuickPreviewModal"));

const QuickPreviewContext = createContext(null);

export function QuickPreviewProvider({ children }) {
  const [preview, setPreview] = useState(null);

  const openPreview = useCallback((doc) => {
    if (!doc?.id) return;
    setPreview(doc);
  }, []);

  const closePreview = useCallback(() => {
    setPreview(null);
  }, []);

  return (
    <QuickPreviewContext.Provider value={{ preview, openPreview, closePreview }}>
      {children}
      {preview && (
        <Suspense fallback={null}>
          <QuickPreviewModal doc={preview} onClose={closePreview} />
        </Suspense>
      )}
    </QuickPreviewContext.Provider>
  );
}

export function useQuickPreview() {
  const ctx = useContext(QuickPreviewContext);
  if (!ctx) {
    throw new Error("useQuickPreview must be used within a QuickPreviewProvider");
  }
  return ctx;
}
