import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import toast from "react-hot-toast";
import { Sparkles } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { updateRecommendationProfile } from "../../api/users";
import { FieldError } from "../ui";
import { applyServerFieldErrors } from "../../utils/validation";

const PROFILE_TYPE_VALUES = ["", "student", "teacher", "parent", "professional", "researcher", "other"];
const EDUCATION_LEVEL_VALUES = ["", "college", "lycee", "universite", "master", "doctorat", "formation", "autre"];
const LEARNING_GOAL_VALUES = ["", "revision", "examens", "recherche", "enseignement", "carriere", "culture"];

const MAX_INTERESTS = 8;
const MAX_INTEREST_LENGTH = 40;
const MAX_FIELD_LENGTH = 80;
const MAX_INSTITUTION_LENGTH = 120;

const inputClass =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 transition-colors focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100";
const labelClass = "mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300";

function fromUser(user) {
  return {
    profileType: user?.profile_type || "",
    educationLevel: user?.education_level || "",
    fieldOfStudy: user?.field_of_study || "",
    institution: user?.institution || "",
    interests: (user?.interests || []).join(", "),
    learningGoal: user?.learning_goal || ""
  };
}

function optionLabel(t, prefix, value) {
  const suffix = value ? value.charAt(0).toUpperCase() + value.slice(1) : "Empty";
  return t(`profile.${prefix}${suffix}`);
}

export default function RecommendationProfileForm() {
  const { t } = useTranslation();
  const { user, setUser } = useAuth();
  const [form, setForm] = useState(() => fromUser(user));
  const [saving, setSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});

  useEffect(() => {
    setForm({
      profileType: user?.profile_type || "",
      educationLevel: user?.education_level || "",
      fieldOfStudy: user?.field_of_study || "",
      institution: user?.institution || "",
      interests: (user?.interests || []).join(", "),
      learningGoal: user?.learning_goal || ""
    });
  }, [
    user?.profile_type,
    user?.education_level,
    user?.field_of_study,
    user?.institution,
    user?.interests,
    user?.learning_goal
  ]);

  const update = (field, value) => {
    setForm((current) => ({ ...current, [field]: value }));
    setFieldErrors((current) => ({ ...current, [field]: "" }));
  };

  const submit = async (event) => {
    event.preventDefault();
    const interests = form.interests
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);
    const uniqueInterests = [];
    const seen = new Set();
    for (const interest of interests) {
      const key = interest.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      uniqueInterests.push(interest);
    }

    const nextErrors = {};
    if (uniqueInterests.length > MAX_INTERESTS) {
      nextErrors.interests = t("profile.recoTooManyInterests", { max: MAX_INTERESTS });
    } else if (uniqueInterests.some((interest) => interest.length > MAX_INTEREST_LENGTH)) {
      nextErrors.interests = t("profile.recoInterestTooLong", { max: MAX_INTEREST_LENGTH });
    }
    if (form.fieldOfStudy.trim().length > MAX_FIELD_LENGTH) {
      nextErrors.fieldOfStudy = t("profile.recoFieldTooLong", { max: MAX_FIELD_LENGTH });
    }
    if (form.institution.trim().length > MAX_INSTITUTION_LENGTH) {
      nextErrors.institution = t("profile.recoInstitutionTooLong", { max: MAX_INSTITUTION_LENGTH });
    }
    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSaving(true);
    try {
      const res = await updateRecommendationProfile({
        profileType: form.profileType || null,
        educationLevel: form.educationLevel || null,
        fieldOfStudy: form.fieldOfStudy.trim() || null,
        institution: form.institution.trim() || null,
        interests: uniqueInterests,
        learningGoal: form.learningGoal || null
      });
      setUser((current) => (current ? { ...current, ...res.data.user } : current));
      setFieldErrors({});
      toast.success(t("profile.recoSaved"));
    } catch (err) {
      if (!applyServerFieldErrors(err, setFieldErrors)) {
        toast.error(err.response?.data?.error?.message || t("profile.recoSaveError"));
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <section
      aria-labelledby="reco-profile-title"
      className="mt-5 border-t border-slate-100 pt-5 dark:border-slate-700"
    >
      <div className="mb-4 flex items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700 dark:bg-teal-950/40 dark:text-teal-300">
          <Sparkles className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          <h3 id="reco-profile-title" className="font-bold text-slate-900 dark:text-slate-100">
            {t("profile.recoProfileTitle")}
          </h3>
          <p className="mt-0.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
            {t("profile.recoProfileDesc")}
          </p>
        </div>
      </div>

      <form onSubmit={submit} className="space-y-3" noValidate>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="reco-profile-type" className={labelClass}>{t("profile.recoProfileType")}</label>
            <select
              id="reco-profile-type"
              value={form.profileType}
              onChange={(event) => update("profileType", event.target.value)}
              className={inputClass}
            >
              {PROFILE_TYPE_VALUES.map((value) => (
                <option key={value || "empty"} value={value}>
                  {optionLabel(t, "recoProfileType", value)}
                </option>
              ))}
            </select>
            <FieldError message={fieldErrors.profileType} />
          </div>

          <div>
            <label htmlFor="reco-education-level" className={labelClass}>{t("profile.recoEducationLevel")}</label>
            <select
              id="reco-education-level"
              value={form.educationLevel}
              onChange={(event) => update("educationLevel", event.target.value)}
              className={inputClass}
            >
              {EDUCATION_LEVEL_VALUES.map((value) => (
                <option key={value || "empty"} value={value}>
                  {optionLabel(t, "recoEducationLevel", value)}
                </option>
              ))}
            </select>
            <FieldError message={fieldErrors.educationLevel} />
          </div>

          <div>
            <label htmlFor="reco-field-of-study" className={labelClass}>{t("profile.recoFieldOfStudy")}</label>
            <input
              id="reco-field-of-study"
              type="text"
              value={form.fieldOfStudy}
              onChange={(event) => update("fieldOfStudy", event.target.value)}
              maxLength={MAX_FIELD_LENGTH}
              placeholder={t("profile.recoFieldOfStudyPlaceholder")}
              className={inputClass}
            />
            <FieldError message={fieldErrors.fieldOfStudy} />
          </div>

          <div>
            <label htmlFor="reco-institution" className={labelClass}>{t("profile.recoInstitution")}</label>
            <input
              id="reco-institution"
              type="text"
              value={form.institution}
              onChange={(event) => update("institution", event.target.value)}
              maxLength={MAX_INSTITUTION_LENGTH}
              placeholder={t("profile.recoInstitutionPlaceholder")}
              className={inputClass}
            />
            <FieldError message={fieldErrors.institution} />
          </div>
        </div>

        <div>
          <label htmlFor="reco-interests" className={labelClass}>{t("profile.recoInterests")}</label>
          <input
            id="reco-interests"
            type="text"
            value={form.interests}
            onChange={(event) => update("interests", event.target.value)}
            placeholder={t("profile.recoInterestsPlaceholder")}
            aria-describedby="reco-interests-hint"
            className={inputClass}
          />
          <p id="reco-interests-hint" className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {t("profile.recoInterestsHint", { max: MAX_INTERESTS })}
          </p>
          <FieldError message={fieldErrors.interests} />
        </div>

        <div>
          <label htmlFor="reco-learning-goal" className={labelClass}>{t("profile.recoLearningGoal")}</label>
          <select
            id="reco-learning-goal"
            value={form.learningGoal}
            onChange={(event) => update("learningGoal", event.target.value)}
            className={inputClass}
          >
            {LEARNING_GOAL_VALUES.map((value) => (
              <option key={value || "empty"} value={value}>
                {optionLabel(t, "recoLearningGoal", value)}
              </option>
            ))}
          </select>
          <FieldError message={fieldErrors.learningGoal} />
        </div>

        <div className="flex flex-col gap-2 pt-1 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">{t("profile.recoPrivacy")}</p>
          <button
            type="submit"
            disabled={saving}
            className="w-full shrink-0 rounded-lg bg-teal-700 px-3 py-2 text-sm font-medium text-white transition-colors hover:bg-teal-800 disabled:opacity-40 sm:w-auto"
          >
            {saving ? t("common.loading") : t("profile.recoSave")}
          </button>
        </div>
      </form>
    </section>
  );
}
