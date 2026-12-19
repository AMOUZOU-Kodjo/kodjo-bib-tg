import client from "./client";

export const getDocuments = (params) => client.get("/documents", { params });
export const getDocument = (id) => client.get(`/documents/${id}`);
export const getDocumentRecommendations = (id, params) => client.get(`/documents/${id}/recommendations`, { params });
export const getRecommendedDocuments = (params) => client.get("/documents/recommendations", { params });
export const getDocumentCategories = () => client.get("/documents/meta/categories");
export const getDocumentStats = () => client.get("/documents/meta/stats");
export const suggestDocumentCategory = (filename) => client.post("/documents/suggest-category", { filename });
export const getDocumentPreview = (id) => client.get(`/documents/${id}/preview`);
export const getDocumentPreviewContent = (id) => client.get(`/documents/${id}/preview-content`);
export const getDocumentViewFile = (id) => {
  const base = import.meta.env.VITE_API_URL || "http://localhost:4000/api";
  return `${base}/documents/${id}/view-file`;
};
export const fetchDocumentViewBlob = (id) =>
  client.get(`/documents/${id}/view-file`, {
    responseType: "blob",
    withCredentials: true,
    // Un PDF volumineux peut mettre plus de 30 s à traverser le backend.
    timeout: 120000,
    // L'aperçu a déjà son propre état de chargement : pas de toast « réveil ».
    skipWakeupToast: true
  });
export const checkDocumentDuplicate = (hash) => client.get("/documents/check-duplicate", { params: { hash } });
export const uploadDocument = (formData, onProgress) =>
  client.post("/documents", formData, {
    headers: { "Content-Type": "multipart/form-data" },
    timeout: 600000,
    onUploadProgress: (event) => {
      if (!onProgress || !event.total) return;
      onProgress(Math.min(100, Math.round((event.loaded * 100) / event.total)));
    }
  });
export const updateDocument = (id, data) => client.patch(`/documents/${id}`, data);
export const deleteDocument = (id) => client.delete(`/documents/${id}`);
export const restoreDocument = (id) => client.post(`/documents/${id}/restore`);
export const deleteDocumentPermanently = (id) => client.delete(`/documents/${id}/permanent`);
export const featureDocument = (id) => client.post(`/documents/${id}/feature`);
export const viewDocument = (id) => client.post(`/documents/${id}/view`);
export const likeDocument = (id) => client.post(`/documents/${id}/like`);
export const toggleFavorite = (id) => client.post(`/documents/${id}/favorite`);
export const downloadDocument = (id) => client.post(`/documents/${id}/download`);
export const purchaseDocument = (id, data = {}) => client.post(`/documents/${id}/purchase`, data);
export const getDocumentPurchaseStatus = (id) => client.get(`/documents/${id}/purchase-status`);
export const contactAuthor = (id, data) => client.post(`/documents/${id}/contact`, data);
export const getDocumentShareLink = (id, expiresIn) =>
  client.get(`/documents/${id}/share`, expiresIn ? { params: { expiresIn } } : undefined);
export const createDocumentShareLink = (id, options = {}) => {
  const { rotate = false, expiresIn } = typeof options === "boolean" ? { rotate: options } : options;
  return client.post(`/documents/${id}/share`, { rotate, ...(expiresIn ? { expiresIn } : {}) });
};
export const disableDocumentShare = (id) => client.delete(`/documents/${id}/share`);
