import { createContext, use, useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import {
  createTranslator,
  defaultLocale,
  dirFor,
  isLocale,
  LOCALE_STORAGE_KEY,
  type Locale,
  type Messages,
  type Translator,
} from "./index";

type I18nValue = {
  locale: Locale;
  dir: "ltr" | "rtl";
  setLocale: (locale: Locale) => void;
  t: Translator<string>;
};

const I18nContext = createContext<I18nValue | null>(null);

function initialLocale(): Locale {
  if (typeof window === "undefined") return defaultLocale;
  const saved = window.localStorage.getItem(LOCALE_STORAGE_KEY);
  return isLocale(saved) ? saved : defaultLocale;
}

/**
 * Holds the app's language. Switching is instant (no reload): it updates
 * <html lang dir> and remembers the choice.
 */
export function I18nProvider<Keys extends string>({
  messages,
  children,
}: {
  messages: Messages<Keys>;
  children: ReactNode;
}) {
  const [locale, setLocaleState] = useState<Locale>(initialLocale);

  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = dirFor(locale);
  }, [locale]);

  const setLocale = useCallback((next: Locale) => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, next);
    setLocaleState(next);
  }, []);

  const value = useMemo<I18nValue>(
    () => ({
      locale,
      dir: dirFor(locale),
      setLocale,
      t: createTranslator(messages, locale) as Translator<string>,
    }),
    [locale, messages, setLocale],
  );

  return <I18nContext value={value}>{children}</I18nContext>;
}

/** Typed access to the app's messages. Each app wraps it with its own key type. */
export function useI18n<Keys extends string>(): Omit<I18nValue, "t"> & { t: Translator<Keys> } {
  const value = use(I18nContext);
  if (!value) throw new Error("useI18n must be used inside <I18nProvider>");
  return value;
}
