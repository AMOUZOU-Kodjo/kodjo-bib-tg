import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import LegalLayout from "../components/layout/LegalLayout";

export default function MentionsLegales() {
  const { t } = useTranslation();
  const sections = useMemo(() => {
    const content = t("legal.mentions.sections", { returnObjects: true });
    return Array.isArray(content) ? content : [];
  }, [t]);

  return (
    <LegalLayout
      title={t("legal.mentions.title")}
      subtitle={t("legal.mentions.subtitle")}
      description={t("legal.mentions.seoDesc")}
      lastUpdated={t("legal.mentions.updated")}
      updatedIso="2026-12-07"
      sections={sections}
    />
  );
}
