import toast from "react-hot-toast";
import i18n from "../i18n";

/*
 * Client HTTP léger basé sur XMLHttpRequest (aucune dépendance externe).
 * Il expose la même interface que l'ancien client axios : client.get/post/...,
 * client(config), client.defaults, et des erreurs avec `response`, `config`,
 * `request` et `code`, pour ne rien changer aux appelants.
 *
 * XHR est choisi plutôt que fetch pour conserver la progression des uploads
 * (FormData) et l'annulation via AbortSignal.
 */

const client = function client(config) {
  return dispatch(config);
};

client.defaults = {
  baseURL: import.meta.env.VITE_API_URL || "http://localhost:4000/api",
  withCredentials: true,
  timeout: 30000
};

const RETRYABLE_GET = new Set(["get", "head"]);
const MAX_RETRIES = 2;

let wakeUpToastId = null;

function isTransient(err) {
  if (err.code === "ECONNABORTED" || err.code === "ERR_CANCELED") return false;
  if (!err.response) return true;
  return err.response.status >= 500;
}

function makeError(message, config, request, response, code) {
  const error = new Error(message);
  error.config = config;
  error.request = request;
  if (response) error.response = response;
  if (code) error.code = code;
  return error;
}

function buildUrl(url, params) {
  const base = String(client.defaults.baseURL || "").replace(/\/+$/, "");
  const full = /^https?:\/\//i.test(url) ? url : `${base}${String(url).startsWith("/") ? "" : "/"}${url}`;
  if (!params) return full;

  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null) continue;
    if (Array.isArray(value)) {
      for (const item of value) {
        if (item !== undefined && item !== null) search.append(`${key}[]`, String(item));
      }
    } else if (value instanceof Date) {
      search.append(key, value.toISOString());
    } else {
      search.append(key, String(value));
    }
  }

  const query = search.toString();
  if (!query) return full;
  return `${full}${full.includes("?") ? "&" : "?"}${query}`;
}

function parseHeaders(rawHeaders) {
  const headers = {};
  for (const line of String(rawHeaders || "").split(/\r?\n/)) {
    const index = line.indexOf(":");
    if (index > 0) headers[line.slice(0, index).trim().toLowerCase()] = line.slice(index + 1).trim();
  }
  return headers;
}

function parseBody(xhr, responseType) {
  if (responseType === "blob" || responseType === "arraybuffer") return xhr.response;
  const text = xhr.responseText;
  if (!text) return null;
  const contentType = xhr.getResponseHeader("content-type") || "";
  if (contentType.includes("application/json")) {
    try {
      return JSON.parse(text);
    } catch {
      return text;
    }
  }
  return text;
}

function send(config) {
  return new Promise((resolve, reject) => {
    const method = String(config.method || "get").toLowerCase();
    const xhr = new XMLHttpRequest();
    const headers = { Accept: "application/json", ...(config.headers || {}) };
    let body = config.data;

    const isFormData = typeof FormData !== "undefined" && body instanceof FormData;
    if (body !== undefined && body !== null && !isFormData && typeof body === "object" && !(body instanceof Blob)) {
      body = JSON.stringify(body);
      if (!headers["Content-Type"] && !headers["content-type"]) headers["Content-Type"] = "application/json";
    }
    // Le navigateur doit générer lui-même le boundary multipart.
    if (isFormData) {
      delete headers["Content-Type"];
      delete headers["content-type"];
    }

    xhr.open(String(method).toUpperCase(), buildUrl(config.url, config.params), true);
    xhr.withCredentials = config.withCredentials ?? client.defaults.withCredentials;
    xhr.timeout = config.timeout ?? client.defaults.timeout;
    xhr.responseType =
      config.responseType === "blob" ? "blob" : config.responseType === "arraybuffer" ? "arraybuffer" : "text";

    for (const [key, value] of Object.entries(headers)) {
      if (value !== undefined && value !== null) xhr.setRequestHeader(key, value);
    }

    if (typeof config.onUploadProgress === "function" && xhr.upload) {
      xhr.upload.onprogress = (event) => {
        config.onUploadProgress({
          loaded: event.loaded,
          total: event.lengthComputable ? event.total : undefined,
          lengthComputable: event.lengthComputable
        });
      };
    }

    if (config.signal) {
      if (config.signal.aborted) {
        reject(makeError("canceled", config, xhr, null, "ERR_CANCELED"));
        return;
      }
      config.signal.addEventListener("abort", () => xhr.abort(), { once: true });
    }

    xhr.onload = () => {
      const response = {
        data: parseBody(xhr, config.responseType),
        status: xhr.status,
        statusText: xhr.statusText,
        headers: parseHeaders(xhr.getAllResponseHeaders()),
        config,
        request: xhr
      };
      if (xhr.status >= 200 && xhr.status < 300) resolve(response);
      else reject(makeError(`Request failed with status code ${xhr.status}`, config, xhr, response));
    };
    xhr.onerror = () => reject(makeError("Network Error", config, xhr));
    xhr.ontimeout = () =>
      reject(makeError(`timeout of ${xhr.timeout}ms exceeded`, config, xhr, null, "ECONNABORTED"));
    xhr.onabort = () => reject(makeError("canceled", config, xhr, null, "ERR_CANCELED"));

    xhr.send(body ?? null);
  });
}

async function dispatch(config) {
  try {
    const response = await send(config);
    if (wakeUpToastId) {
      toast.dismiss(wakeUpToastId);
      wakeUpToastId = null;
    }
    return response;
  } catch (err) {
    const failedConfig = err.config || config;
    const method = String(failedConfig.method || "get").toLowerCase();
    const retryCount = failedConfig.__retryCount || 0;
    const canRetry =
      RETRYABLE_GET.has(method) &&
      isTransient(err) &&
      retryCount < MAX_RETRIES &&
      !failedConfig.__noRetry;

    if (canRetry) {
      failedConfig.__retryCount = retryCount + 1;
      await new Promise((resolve) => setTimeout(resolve, 600 * 2 ** retryCount));
      return dispatch(failedConfig);
    }

    const isNetworkOrTimeout =
      err.code === "ECONNABORTED" ||
      err.message?.includes("timeout") ||
      (!err.response && err.request);

    if (isNetworkOrTimeout && !wakeUpToastId && !failedConfig.skipWakeupToast) {
      wakeUpToastId = "server-wakeup";
      toast.loading(i18n.t("common.serverWaking"), {
        id: wakeUpToastId,
        duration: 15000
      });
    }

    if (wakeUpToastId && err.response) {
      toast.dismiss(wakeUpToastId);
      wakeUpToastId = null;
    }

    throw err;
  }
}

for (const method of ["get", "delete", "head", "options"]) {
  client[method] = (url, config = {}) => dispatch({ ...config, url, method });
}

for (const method of ["post", "put", "patch"]) {
  client[method] = (url, data, config = {}) => dispatch({ ...config, url, data, method });
}

export default client;
