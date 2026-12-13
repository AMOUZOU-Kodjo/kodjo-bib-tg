import assert from "node:assert/strict";
import test from "node:test";

import {
  asString,
  collectFieldErrors,
  fieldError,
  firstFieldError,
  hasFieldErrors,
  isEmail,
  normalizeEmail,
  normalizePhone,
  normalizeText,
  validationError
} from "../src/utils/validation.js";

function fakeResponse() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    }
  };
}

test("asString ne garde que les chaînes", () => {
  assert.equal(asString("abc"), "abc");
  assert.equal(asString(42), "");
  assert.equal(asString(null), "");
  assert.equal(asString(undefined), "");
});

test("normalizeEmail supprime les espaces et passe en minuscules", () => {
  assert.equal(normalizeEmail("  Marie.DUPONT@Example.COM "), "marie.dupont@example.com");
  assert.equal(normalizeEmail(null), "");
});

test("normalizeText aplatit les retours à la ligne sauf en mode multiligne", () => {
  assert.equal(normalizeText("  bonjour\n\tle monde  "), "bonjour le monde");
  assert.equal(normalizeText("ligne 1\nligne 2", { multiline: true }), "ligne 1\nligne 2");
});

test("normalizePhone accepte les formats usuels et rejette le reste", () => {
  assert.equal(normalizePhone("+228 91 03 87 27"), "+22891038727");
  assert.equal(normalizePhone("91.03.87.27"), "91038727");
  assert.equal(normalizePhone("123"), null);
  assert.equal(normalizePhone("+228 91 03 87 27 99 00 11"), null);
});

test("isEmail valide une adresse simple", () => {
  assert.equal(isEmail("test@example.com"), true);
  assert.equal(isEmail(" test@example.com "), true);
  assert.equal(isEmail("test@example"), false);
  assert.equal(isEmail(""), false);
});

test("collectFieldErrors garde le premier message par champ", () => {
  const fields = collectFieldErrors([
    ["email", true, "Email invalide"],
    ["email", true, "Autre message"],
    ["password", false, "Jamais affiché"],
    ["", true, "Champ sans nom ignoré"]
  ]);
  assert.deepEqual(fields, { email: "Email invalide" });
  assert.equal(hasFieldErrors(fields), true);
  assert.equal(hasFieldErrors({}), false);
  assert.equal(firstFieldError(fields), "Email invalide");
  assert.equal(firstFieldError({}, "Erreur par défaut"), "Erreur par défaut");
});

test("validationError renvoie un contrat { error: { code, message, fields } }", () => {
  const res = fakeResponse();
  validationError(res, { email: "Email invalide" });
  assert.equal(res.statusCode, 400);
  assert.deepEqual(res.body, {
    error: {
      code: "VALIDATION_ERROR",
      message: "Email invalide",
      fields: { email: "Email invalide" }
    }
  });
});

test("fieldError permet de changer le statut et le code", () => {
  const res = fakeResponse();
  fieldError(res, "code", "Code expiré", { code: "CODE_EXPIRED", status: 410 });
  assert.equal(res.statusCode, 410);
  assert.equal(res.body.error.code, "CODE_EXPIRED");
  assert.equal(res.body.error.message, "Code expiré");
});
