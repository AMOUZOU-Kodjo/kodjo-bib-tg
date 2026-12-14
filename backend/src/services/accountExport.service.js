import JSZip from "jszip";

const MAX_DOCUMENTS = 200;
const MAX_TOTAL_BYTES = 80 * 1024 * 1024;

export class ExportLimitError extends Error {
  constructor(message, code) {
    super(message);
    this.code = code;
  }
}

export function safeExportFilename(name, index) {
  const cleaned = String(name || "document")
    .split(/[\\/]/)
    .pop()
    .replace(/[^\p{L}\p{N}._-]+/gu, "_")
    .slice(0, 120)
    .replace(/^[._]+/, "") || "document";
  return `${String(index + 1).padStart(3, "0")}-${cleaned}`;
}

/*
 * Construit un ZIP avec les fichiers de l'utilisateur et un manifeste JSON.
 * Un fichier illisible ou trop volumineux est signalé dans le manifeste sans
 * faire échouer tout l'export : l'utilisateur doit pouvoir récupérer le reste.
 */
export async function buildAccountExport({ user, documents, fetchFile }) {
  if (!Array.isArray(documents)) throw new Error("Documents invalides");
  if (documents.length > MAX_DOCUMENTS) {
    throw new ExportLimitError(`Export limité à ${MAX_DOCUMENTS} documents`, "EXPORT_TOO_MANY_DOCUMENTS");
  }

  const zip = new JSZip();
  const failedDocuments = [];
  let exportedBytes = 0;

  for (const [index, doc] of documents.entries()) {
    const entryName = `documents/${safeExportFilename(doc.original_filename, index)}`;
    try {
      const buffer = await fetchFile(doc);
      const bytes = Buffer.isBuffer(buffer) ? buffer.length : Buffer.byteLength(buffer);
      if (exportedBytes + bytes > MAX_TOTAL_BYTES) {
        failedDocuments.push({ id: doc.id, reason: "size_limit" });
        continue;
      }
      const date = new Date(doc.created_at);
      zip.file(entryName, buffer, {
        binary: true,
        date: Number.isNaN(date.getTime()) ? new Date() : date
      });
      exportedBytes += bytes;
    } catch {
      failedDocuments.push({ id: doc.id, reason: "fetch_failed" });
    }
  }

  const metadata = {
    format: "archivia-export-v1",
    exportedAt: new Date().toISOString(),
    account: {
      id: user?.id || null,
      email: user?.email || null,
      display_name: user?.display_name || null,
      account_type: user?.account_type || "user",
      profile_type: user?.profile_type || null,
      education_level: user?.education_level || null,
      field_of_study: user?.field_of_study || null,
      institution: user?.institution || null,
      interests: user?.interests || [],
      learning_goal: user?.learning_goal || null,
      created_at: user?.created_at || null
    },
    documents: documents.map((doc) => ({
      id: doc.id,
      title: doc.title,
      description: doc.description,
      category: doc.category,
      tags: doc.tags,
      visibility: doc.visibility,
      price: doc.price,
      original_filename: doc.original_filename,
      mime_type: doc.mime_type,
      size_bytes: doc.size_bytes,
      created_at: doc.created_at,
      storage_key: doc.cloudinary_public_id || null,
      view_count: doc.view_count,
      download_count: doc.download_count,
      like_count: doc.like_count
    })),
    failedDocuments,
    totals: {
      documents: documents.length,
      exportedFiles: documents.length - failedDocuments.length,
      exportedBytes
    }
  };

  zip.file("metadonnees.json", JSON.stringify(metadata, null, 2));
  const buffer = await zip.generateAsync({
    type: "nodebuffer",
    compression: "DEFLATE",
    compressionOptions: { level: 1 },
    streamFiles: true
  });
  return { buffer, metadata };
}
