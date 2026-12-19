import { type Locale, LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { createI18n } from "@orvistra/i18n/react";
import { render } from "@testing-library/react";
import type { ReactElement } from "react";

// The shared catalogs only, as createI18n adds them to every app.
const { I18nProvider } = createI18n();

/** Renders inside the shared messages, as the apps do, in the given language. */
export function renderWithI18n(ui: ReactElement, locale: Locale = "en") {
  window.localStorage.setItem(LOCALE_STORAGE_KEY, locale);
  return render(<I18nProvider>{ui}</I18nProvider>);
}
