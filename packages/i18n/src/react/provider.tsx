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
  /** False in an English-only app (the admin): the language switch hides itself. */
  canSwitch: boolean;
  t: Translator<Keys>;
  /** Whether a key has text (for keys that come from data, such as a form error). */
  has: (key: string) => key is Keys;
};

export const I18nContext = createContext<I18nValue | null>(null);

/**
 * `?lang=` in the address (the landing's sign-in and sign-up buttons pass the visitor's language)
 * wins and is remembered; else the saved choice; else English.
 */
function savedLocale(): Locale {
  if (typeof window === "undefined") return defaultLocale;
  const asked = new URLSearchParams(window.location.search).get("lang");
  if (isLocale(asked)) {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, asked);
    return asked;
  }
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
  englishOnly = false,
}: {
  messages: Messages<string>;
  children: ReactNode;
  /** Always English, never saved or switched (the admin, decided 2026-12-12). */
  englishOnly?: boolean;
}) {
  const [locale, setLocaleState] = useState<Locale>(() => (englishOnly ? "en" : savedLocale()));

  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = dirFor(locale);
  }, [locale]);

  const setLocale = useCallback(
    (next: Locale) => {
      if (englishOnly) return;
      window.localStorage.setItem(LOCALE_STORAGE_KEY, next);
      setLocaleState(next);
    },
    [englishOnly],
  );

  const value = useMemo<I18nValue>(
    () => ({
      locale,
      dir: dirFor(locale),
      setLocale,
      canSwitch: !englishOnly,
      t: createTranslator(messages, locale),
      has: (key: string): key is string => key in messages[locale],
    }),
    [locale, messages, setLocale, englishOnly],
  );

  return <I18nContext value={value}>{children}</I18nContext>;
}

/** The current language and translator. Untyped keys: apps use the `useT` from `createI18n`. */
export function useI18n<Keys extends string = string>(): I18nValue<Keys> {
  const value = use(I18nContext);
  if (!value) throw new Error("useI18n must be used inside the app's <I18nProvider>");
  return value as unknown as I18nValue<Keys>;
}
