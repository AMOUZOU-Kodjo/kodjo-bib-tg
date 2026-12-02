import { Readable } from "node:stream";
import { getSignedViewUrl } from "./cloudinary.service.js";

const SAFE_INLINE_MIME_TYPES = new Set([
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp",
  "image/bmp",
  "image/tiff",
  "text/plain"
]);

const PREVIEW_MAX_FILE_BYTES = 30 * 1024 * 1024;
const PREVIEW_MAX_TEXT_CHARS = 20000;
const PREVIEW_MAX_TABLE_ROWS = 100;
const PREVIEW_MAX_TABLE_COLS = 10;
const PREVIEW_MAX_SLIDES = 40;

const SIMPLE_PREVIEW_MIME_TYPES = new Set([
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "text/plain",
  "text/csv"
]);

function fileExtension(filename) {
  return String(filename || "").toLowerCase().split(".").pop();
}

function previewError(code, message) {
  const err = new Error(message);
  err.code = code;
  return err;
}

function cleanPreviewText(value) {
  return String(value || "")
    .replace(/\r\n/g, "\n")
    .replace(/\u0000/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function decodeXmlEntities(value) {
  return String(value || "")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(Number(dec)))
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
}

function formatCellValue(value) {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === "object") {
    if (Array.isArray(value.richText)) {
      return value.richText.map((part) => part?.text || "").join("");
    }
    if (value.text !== undefined) return String(value.text);
    if (value.result !== undefined) return String(value.result);
    if (value.formula !== undefined) return String(value.result ?? "");
    if (value.error !== undefined) return String(value.error);
    try {
      return JSON.stringify(value);
    } catch {
      return "";
    }
  }
  return String(value);
}

export async function fetchDocumentBuffer(doc) {
  const url = await getSignedViewUrl(
    doc.cloudinary_public_id,
    doc.original_filename,
    doc.cloudinary_resource_type
  );
  const response = await fetch(url);
  if (!response.ok) {
    throw previewError("PREVIEW_FETCH_FAILED", "Impossible de récupérer le document");
  }
  const declaredSize = Number(response.headers.get("content-length") || 0);
  if (declaredSize > PREVIEW_MAX_FILE_BYTES) {
    throw previewError("PREVIEW_TOO_LARGE", "Document trop volumineux pour un aperçu");
  }
  const buffer = Buffer.from(await response.arrayBuffer());
  if (buffer.length > PREVIEW_MAX_FILE_BYTES) {
    throw previewError("PREVIEW_TOO_LARGE", "Document trop volumineux pour un aperçu");
  }
  return buffer;
}

async function extractTextPreview(buffer) {
  const text = cleanPreviewText(buffer.toString("utf8"));
  return {
    kind: "text",
    text: text.slice(0, PREVIEW_MAX_TEXT_CHARS),
    truncated: text.length > PREVIEW_MAX_TEXT_CHARS
  };
}

async function extractDocxPreview(buffer) {
  const mammothModule = await import("mammoth");
  const mammoth = mammothModule.default || mammothModule;
  const result = await mammoth.extractRawText({ buffer });
  const text = cleanPreviewText(result.value);
  return {
    kind: "text",
    text: text.slice(0, PREVIEW_MAX_TEXT_CHARS),
    truncated: text.length > PREVIEW_MAX_TEXT_CHARS
  };
}

async function loadExcelWorkbook(buffer, isCsv) {
  const excelModule = await import("exceljs");
  const ExcelJS = excelModule.default || excelModule;
  const workbook = new ExcelJS.Workbook();
  if (isCsv) {
    await workbook.csv.read(Readable.from([buffer]));
  } else {
    await workbook.xlsx.load(buffer);
  }
  return workbook;
}

async function extractSheetPreview(buffer, isCsv) {
  const workbook = await loadExcelWorkbook(buffer, isCsv);
  const worksheet = workbook.worksheets[0];
  if (!worksheet) return { kind: "table", sheetName: "", rows: [], truncated: false };

  const totalRows = Math.max(worksheet.actualRowCount || 0, worksheet.rowCount || 0);
  const totalCols = Math.max(worksheet.actualColumnCount || 0, worksheet.columnCount || 0);
  const rowCount = Math.min(totalRows, PREVIEW_MAX_TABLE_ROWS);
  const colCount = Math.min(totalCols, PREVIEW_MAX_TABLE_COLS);
  const rows = [];

  for (let rowNumber = 1; rowNumber <= rowCount; rowNumber += 1) {
    const row = worksheet.getRow(rowNumber);
    const values = [];
    for (let colNumber = 1; colNumber <= colCount; colNumber += 1) {
      values.push(formatCellValue(row.getCell(colNumber).value).slice(0, 500));
    }
    if (values.some((value) => value !== "")) rows.push(values);
  }

  return {
    kind: "table",
    sheetName: worksheet.name || "",
    rows,
    truncated: totalRows > PREVIEW_MAX_TABLE_ROWS || totalCols > PREVIEW_MAX_TABLE_COLS
  };
}

async function extractPptxPreview(buffer) {
  const jszipModule = await import("jszip");
  const JSZip = jszipModule.default || jszipModule;
  const zip = await JSZip.loadAsync(buffer);
  const slideNames = Object.keys(zip.files)
    .filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name))
    .sort((a, b) => {
      const aNumber = Number(a.match(/slide(\d+)\.xml$/)?.[1] || 0);
      const bNumber = Number(b.match(/slide(\d+)\.xml$/)?.[1] || 0);
      return aNumber - bNumber;
    });

  const slides = [];
  for (const name of slideNames.slice(0, PREVIEW_MAX_SLIDES)) {
    const xml = await zip.file(name)?.async("string");
    if (!xml) continue;
    const lines = [];
    const regex = /<a:t[^>]*>([\s\S]*?)<\/a:t>/g;
    let match;
    while ((match = regex.exec(xml)) !== null) {
      const line = cleanPreviewText(decodeXmlEntities(match[1]));
      if (line) lines.push(line);
    }
    slides.push({
      number: Number(name.match(/slide(\d+)\.xml$/)?.[1] || slides.length + 1),
      lines
    });
  }

  return {
    kind: "slides",
    slides,
    truncated: slideNames.length > PREVIEW_MAX_SLIDES
  };
}

export function supportsSimplePreview(mimeType = "", filename = "") {
  const extension = fileExtension(filename);
  const normalizedMimeType = String(mimeType || "").toLowerCase();
  return SIMPLE_PREVIEW_MIME_TYPES.has(normalizedMimeType) || ["docx", "xlsx", "pptx", "txt", "csv"].includes(extension);
}

export async function extractPreviewContent(buffer, mimeType = "", filename = "") {
  const normalizedMimeType = String(mimeType || "").toLowerCase();
  const extension = fileExtension(filename);
  try {
    if (normalizedMimeType === "text/plain" || extension === "txt") {
      return await extractTextPreview(buffer);
    }
    if (extension === "docx" || normalizedMimeType.includes("wordprocessingml.document")) {
      return await extractDocxPreview(buffer);
    }
    if (extension === "xlsx" || normalizedMimeType.includes("spreadsheetml.sheet")) {
      return await extractSheetPreview(buffer, false);
    }
    if (extension === "csv" || normalizedMimeType === "text/csv") {
      return await extractSheetPreview(buffer, true);
    }
    if (extension === "pptx" || normalizedMimeType.includes("presentationml.presentation")) {
      return await extractPptxPreview(buffer);
    }
    return null;
  } catch (err) {
    if (typeof err.code === "string" && err.code.startsWith("PREVIEW_")) throw err;
    throw previewError("PREVIEW_PARSE_FAILED", "Impossible de générer l'aperçu du document");
  }
}

function limitPreviewContent(preview, maxPages) {
  const pages = Math.max(1, Number(maxPages) || 1);
  if (preview.kind === "text") {
    const maxChars = pages * 4000;
    const text = String(preview.text || "");
    if (text.length <= maxChars) return preview;
    return {
      ...preview,
      text: text.slice(0, maxChars),
      truncated: true
    };
  }
  if (preview.kind === "table") {
    const maxRows = pages * 20;
    const rows = Array.isArray(preview.rows) ? preview.rows : [];
    if (rows.length <= maxRows) return preview;
    return {
      ...preview,
      rows: rows.slice(0, maxRows),
      truncated: true
    };
  }
  if (preview.kind === "slides") {
    const slides = Array.isArray(preview.slides) ? preview.slides : [];
    if (slides.length <= pages) return preview;
    return {
      ...preview,
      slides: slides.slice(0, pages),
      truncated: true
    };
  }
  return preview;
}

export async function getDocumentPreviewContent(doc, { maxPages = null } = {}) {
  if (!supportsSimplePreview(doc.mime_type, doc.original_filename)) return null;
  const buffer = await fetchDocumentBuffer(doc);
  const preview = await extractPreviewContent(buffer, doc.mime_type, doc.original_filename);
  if (!preview || !maxPages) return preview;
  return limitPreviewContent(preview, maxPages);
}

export function inlineContentDisposition(filename) {
  const original = String(filename || "document");
  const fallback = original.replace(/[^\x20-\x7E]/g, "_").replace(/["\\\r\n]/g, "_");
  return `inline; filename="${fallback}"; filename*=UTF-8''${encodeURIComponent(original)}`;
}

export function attachmentContentDisposition(filename) {
  const original = String(filename || "document");
  const fallback = original.replace(/[^\x20-\x7E]/g, "_").replace(/["\\\r\n]/g, "_");
  return `attachment; filename="${fallback}"; filename*=UTF-8''${encodeURIComponent(original)}`;
}

export async function streamDocumentFile(doc, req, res, { cacheControl = "private, max-age=300" } = {}) {
  const url = await getSignedViewUrl(
    doc.cloudinary_public_id,
    doc.original_filename,
    doc.cloudinary_resource_type
  );
  const range = req.headers.range;
  const headers = { "Accept-Encoding": "identity" };
  if (range) headers.Range = range;

  const response = await fetch(url, { headers });
  if (!response.ok && response.status !== 206) {
    throw new Error("Erreur récupération fichier");
  }

  const declaredMime = String(doc.mime_type || "").toLowerCase();
  const safeInline = SAFE_INLINE_MIME_TYPES.has(declaredMime);
  res.status(response.status);
  res.setHeader("Content-Type", safeInline ? declaredMime : "application/octet-stream");
  res.setHeader(
    "Content-Disposition",
    safeInline ? inlineContentDisposition(doc.original_filename) : attachmentContentDisposition(doc.original_filename)
  );
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", cacheControl);
  for (const header of ["content-length", "content-range", "accept-ranges", "etag", "last-modified"]) {
    const value = response.headers.get(header);
    if (value) res.setHeader(header, value);
  }

  if (!response.body) {
    res.end();
    return;
  }
  Readable.fromWeb(response.body)
    .on("error", () => {
      if (!res.destroyed) res.destroy();
    })
    .pipe(res);
}
