import { useI18n } from "@orvia/i18n/react";
import type { SharedKey } from "@orvia/i18n";
import { Button } from "../ui/button";

/** Switches English and Arabic in place: no reload, <html lang dir> follows. Needs the app's I18nProvider. */
export function LanguageSwitch() {
  const { t, locale, setLocale } = useI18n<SharedKey>();
  const next = locale === "en" ? "ar" : "en";
  return (
    <Button
      variant="outline"
      size="sm"
      onClick={() => setLocale(next)}
      aria-label={t("common.language")}
    >
      <span lang={next}>{next === "ar" ? t("common.arabic") : t("common.english")}</span>
    </Button>
  );
}
