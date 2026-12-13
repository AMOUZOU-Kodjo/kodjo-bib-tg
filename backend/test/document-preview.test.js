import assert from "node:assert/strict";
import test from "node:test";

process.env.DATABASE_URL ||= "postgres://test:test@localhost:5432/test";
process.env.JWT_SECRET ||= "test-secret-0123456789-0123456789-0123456789";

const { extractPreviewContent } = await import("../src/services/documentStream.service.js");
const ExcelJS = (await import("exceljs")).default;

const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const CSV_MIME = "text/csv";

test("extrait un aperçu tableur depuis un XLSX en mémoire", async () => {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Notes");
  sheet.addRow(["Nom", "Note"]);
  sheet.addRow(["Alice", 18]);
  const buffer = Buffer.from(await workbook.xlsx.writeBuffer());

  const preview = await extractPreviewContent(buffer, XLSX_MIME, "notes.xlsx");
  assert.equal(preview.kind, "table");
  assert.equal(preview.sheetName, "Notes");
  assert.deepEqual(preview.rows[0], ["Nom", "Note"]);
  assert.deepEqual(preview.rows[1], ["Alice", "18"]);
});

test("extrait un aperçu depuis un CSV", async () => {
  const preview = await extractPreviewContent(Buffer.from("a,b\n1,2\n"), CSV_MIME, "test.csv");
  assert.equal(preview.kind, "table");
  assert.deepEqual(preview.rows[1], ["1", "2"]);
});

test("supportsSimplePreview reconnaît les formats attendus", async () => {
  const { supportsSimplePreview } = await import("../src/services/documentStream.service.js");
  assert.equal(supportsSimplePreview(XLSX_MIME, "test.xlsx"), true);
  assert.equal(supportsSimplePreview("application/pdf", "test.pdf"), false);
  assert.equal(supportsSimplePreview("", "test.txt"), true);
});
