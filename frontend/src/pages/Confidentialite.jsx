import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import LegalLayout from "../components/layout/LegalLayout";
import { useSiteSettings } from "../context/SiteSettingsContext";

export default function Confidentialite() {
  const { t } = useTranslation();
  const { siteName } = useSiteSettings();
  const sections = useMemo(() => {
    const content = t("legal.privacy.sections", { returnObjects: true });
    return Array.isArray(content) ? content : [];
  }, [t]);

  return (
    <LegalLayout
      title={t("legal.privacy.title")}
      subtitle={t("legal.privacy.intro", { siteName })}
      description={t("legal.privacy.seoDesc")}
      lastUpdated={t("legal.privacy.updated")}
      updatedIso="2026-12-07"
      sections={sections}
      showCookieSettings
    />
  );
}
