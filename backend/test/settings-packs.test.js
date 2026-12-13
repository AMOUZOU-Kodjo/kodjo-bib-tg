import assert from "node:assert/strict";
import test from "node:test";

process.env.DATABASE_URL ||= "postgres://test:test@localhost:5432/test";
process.env.JWT_SECRET ||= "test-secret-0123456789-0123456789-0123456789";

const { normalizeCreditPacks } = await import("../src/services/settings.service.js");

test("normalizeCreditPacks rejette les valeurs non-tableaux", () => {
  assert.equal(normalizeCreditPacks(null), null);
  assert.equal(normalizeCreditPacks("10"), null);
  assert.equal(normalizeCreditPacks({}), null);
});

test("normalizeCreditPacks nettoie les packs valides", () => {
  const packs = normalizeCreditPacks([
    { id: " starter ", label: "  Découverte  ", credits: 10, price: 500 },
    { id: "pro", label: "Passion", credits: 60, price: 2000 }
  ]);
  assert.deepEqual(packs, [
    { id: "starter", label: "Découverte", credits: 10, bonus: 0, price: 500 },
    { id: "pro", label: "Passion", credits: 60, bonus: 0, price: 2000 }
  ]);
});

test("normalizeCreditPacks ignore les packs invalides", () => {
  const packs = normalizeCreditPacks([
    { id: "ok", credits: 10, price: 500 },
    { id: "zero", credits: 0, price: 500 },
    { id: "negatif", credits: 10, price: -1 },
    { id: "texte", credits: "dix", price: 500 },
    null,
    "invalide"
  ]);
  assert.deepEqual(packs, [{ id: "ok", label: "10 crédits", credits: 10, bonus: 0, price: 500 }]);
});

test("normalizeCreditPacks remplace les identifiants invalides ou dupliqués", () => {
  const packs = normalizeCreditPacks([
    { id: "bad id!", credits: 10, price: 500 },
    { id: "dup", credits: 20, price: 800 },
    { id: "DUP", credits: 30, price: 1200 }
  ]);
  assert.equal(packs[0].id, "pack-1");
  assert.equal(packs[1].id, "dup");
  assert.equal(packs[2].id, "pack-3");
});

test("normalizeCreditPacks limite à 8 packs", () => {
  const packs = normalizeCreditPacks(
    Array.from({ length: 12 }, (_, index) => ({ id: `p${index}`, credits: 10, price: 500 }))
  );
  assert.equal(packs.length, 8);
});

test("normalizeCreditPacks conserve les bonus valides et ignore les bonus invalides", () => {
  const packs = normalizeCreditPacks([
    { id: "plus", credits: 30, bonus: 3, price: 1200 },
    { id: "neg", credits: 10, bonus: -5, price: 500 }
  ]);
  assert.deepEqual(packs, [{ id: "plus", label: "30 crédits", credits: 30, bonus: 3, price: 1200 }]);
});
