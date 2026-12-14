import assert from "node:assert/strict";
import test from "node:test";

import {
  buildDeclaredProfile,
  normalizeRecommendationProfileInput
} from "../src/services/recommendationProfile.service.js";

test("normalizeRecommendationProfileInput accepte un profil complet", () => {
  const { values, fieldErrors } = normalizeRecommendationProfileInput({
    profileType: "student",
    educationLevel: "lycee",
    fieldOfStudy: "  Physique-Chimie  ",
    institution: "Lycée de Lomé",
    interests: "BEPC, mathématiques, bepc",
    learningGoal: "examens"
  });

  assert.deepEqual(fieldErrors, {});
  assert.equal(values.profileType, "student");
  assert.equal(values.educationLevel, "lycee");
  assert.equal(values.fieldOfStudy, "Physique-Chimie");
  assert.equal(values.institution, "Lycée de Lomé");
  assert.deepEqual(values.interests, ["BEPC", "mathématiques"]);
  assert.equal(values.learningGoal, "examens");
});

test("normalizeRecommendationProfileInput vide les champs facultatifs", () => {
  const { values, fieldErrors } = normalizeRecommendationProfileInput({
    profileType: "",
    educationLevel: null,
    fieldOfStudy: "   ",
    interests: ""
  });

  assert.deepEqual(fieldErrors, {});
  assert.equal(values.profileType, null);
  assert.equal(values.educationLevel, null);
  assert.equal(values.fieldOfStudy, null);
  assert.deepEqual(values.interests, []);
});

test("normalizeRecommendationProfileInput rejette les valeurs invalides", () => {
  const { fieldErrors } = normalizeRecommendationProfileInput({
    profileType: "astronaute",
    educationLevel: "inconnu",
    learningGoal: "voyager",
    interests: ["a", "b", "c", "d", "e", "f", "g", "h", "i"]
  });

  assert.equal(fieldErrors.profileType, "Valeur invalide");
  assert.equal(fieldErrors.educationLevel, "Valeur invalide");
  assert.equal(fieldErrors.learningGoal, "Valeur invalide");
  assert.match(fieldErrors.interests, /8 centres/);
});

test("buildDeclaredProfile traduit le profil en signaux de recommandation", () => {
  const declared = buildDeclaredProfile({
    profile_type: "student",
    education_level: "lycee",
    field_of_study: "Physique-Chimie",
    interests: ["BEPC", "Mathématiques"],
    learning_goal: "examens"
  });

  assert.equal(declared.hasProfile, true);
  assert.ok(declared.categories.includes("Cours"));
  assert.ok(declared.categories.includes("Examens / Annales"));
  assert.ok(declared.categories.includes("TD / TP"));
  assert.deepEqual(declared.interests, ["bepc", "mathématiques"]);
  assert.match(declared.profileText, /Physique-Chimie/);
  assert.match(declared.profileText, /bepc/);
});

test("buildDeclaredProfile indique un profil vide", () => {
  const declared = buildDeclaredProfile({
    profile_type: null,
    education_level: null,
    field_of_study: null,
    interests: [],
    learning_goal: null
  });

  assert.equal(declared.hasProfile, false);
  assert.deepEqual(declared.categories, []);
  assert.deepEqual(declared.interests, []);
});
