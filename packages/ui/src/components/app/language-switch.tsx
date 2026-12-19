import { useI18n } from "@orvistra/i18n/react";
import type { SharedKey } from "@orvistra/i18n";
import { Button } from "../ui/button";

/** Switches English and Arabic in place: no reload, <html lang dir> follows. Needs the app's I18nProvider. Hidden in an English-only app. */
export function LanguageSwitch() {
  const { t, locale, setLocale, canSwitch } = useI18n<SharedKey>();
  if (!canSwitch) return null;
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
