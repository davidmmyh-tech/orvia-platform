import {
  createContext,
  use,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { defaultLocale, dirFor, isLocale, LOCALE_STORAGE_KEY, type Locale } from "../locale";
import type { Messages } from "../messages";
import { createTranslator, type Translator } from "../translate";

export type I18nValue<Keys extends string = string> = {
  locale: Locale;
  dir: "ltr" | "rtl";
  setLocale: (locale: Locale) => void;
  t: Translator<Keys>;
  /** Whether a key has text (for keys that come from data, such as a form error). */
  has: (key: string) => key is Keys;
};

export const I18nContext = createContext<I18nValue | null>(null);

function savedLocale(): Locale {
  if (typeof window === "undefined") return defaultLocale;
  const saved = window.localStorage.getItem(LOCALE_STORAGE_KEY);
  return isLocale(saved) ? saved : defaultLocale;
}

/**
 * Holds the app's language. Switching is instant (no reload): it updates
 * <html lang dir> and remembers the choice.
 */
export function MessagesProvider({
  messages,
  children,
}: {
  messages: Messages<string>;
  children: ReactNode;
}) {
  const [locale, setLocaleState] = useState<Locale>(savedLocale);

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
      t: createTranslator(messages, locale),
      has: (key: string): key is string => key in messages[locale],
    }),
    [locale, messages, setLocale],
  );

  return <I18nContext value={value}>{children}</I18nContext>;
}

/** The current language and translator. Untyped keys: apps use the `useT` from `createI18n`. */
export function useI18n<Keys extends string = string>(): I18nValue<Keys> {
  const value = use(I18nContext);
  if (!value) throw new Error("useI18n must be used inside the app's <I18nProvider>");
  return value as unknown as I18nValue<Keys>;
}
