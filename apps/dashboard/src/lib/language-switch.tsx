import { Button } from "@orvia/ui/ui/button";
import { useT } from "./i18n";

/** Switches English and Arabic in place: no reload, <html lang dir> follows. */
export function LanguageSwitch() {
  const { t, locale, setLocale } = useT();
  const next = locale === "en" ? "ar" : "en";
  return (
    <Button variant="ghost" size="sm" onClick={() => setLocale(next)} aria-label={t("common.language")}>
      <span lang={next}>{next === "ar" ? t("common.arabic") : t("common.english")}</span>
    </Button>
  );
}
