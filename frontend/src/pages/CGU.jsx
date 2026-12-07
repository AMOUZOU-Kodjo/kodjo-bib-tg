import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import LegalLayout from "../components/layout/LegalLayout";

export default function CGU() {
  const { t } = useTranslation();
  const sections = useMemo(() => {
    const content = t("legal.terms.sections", { returnObjects: true });
    return Array.isArray(content) ? content : [];
  }, [t]);

  return (
    <LegalLayout
      title={t("legal.terms.title")}
      subtitle={t("legal.terms.subtitle")}
      description={t("legal.terms.seoDesc")}
      lastUpdated={t("legal.terms.updated")}
      updatedIso="2026-12-07"
      sections={sections}
    />
  );
}
