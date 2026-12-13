import assert from "node:assert/strict";
import test from "node:test";

process.env.DATABASE_URL ||= "postgres://test:test@localhost:5432/test";
process.env.JWT_SECRET ||= "test-secret-0123456789-0123456789-0123456789";

const { computeShares } = await import("../src/services/documentSales.service.js");

test("computeShares applique le taux de commission fourni", () => {
  assert.deepEqual(computeShares(5000, 0.12), {
    platformFee: 600,
    sellerShare: 4400,
    commissionRate: 0.12
  });
});

test("computeShares arrondit à deux décimales", () => {
  const { platformFee, sellerShare } = computeShares(999, 0.15);
  assert.equal(platformFee, 149.85);
  assert.equal(sellerShare, 849.15);
  assert.equal(Number((platformFee + sellerShare).toFixed(2)), 999);
});

test("computeShares borne le taux entre 0 et 0.5", () => {
  assert.equal(computeShares(1000, -1).commissionRate, 0);
  assert.equal(computeShares(1000, 2).commissionRate, 0.5);
  assert.equal(computeShares(1000, 2).platformFee, 500);
});

test("computeShares retombe sur le taux configuré pour une valeur invalide", () => {
  const fallback = computeShares(1000);
  const invalid = computeShares(1000, "abc");
  assert.equal(invalid.commissionRate, fallback.commissionRate);
});
