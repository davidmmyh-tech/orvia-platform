/**
 * UI strings for the dashboard and admin. Landing copy lives in @orvia/content.
 * The API never returns display text: it returns keys and enums (errorCode, statuses),
 * and the apps turn them into English or Arabic here.
 */

export type Locale = "en" | "ar";

export const locales: readonly Locale[] = ["en", "ar"] as const;

export const defaultLocale: Locale = "en";

/** localStorage key that remembers the user's language in the apps. */
export const LOCALE_STORAGE_KEY = "orvia-locale";

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (locales as readonly string[]).includes(value);
}

export function dirFor(locale: Locale): "ltr" | "rtl" {
  return locale === "ar" ? "rtl" : "ltr";
}

/**
 * English is the source. Arabic must have exactly the same keys, so a missing
 * translation is a type error. `{name}` placeholders are filled by `format`.
 */
export type Messages<Keys extends string> = Record<Locale, Record<Keys, string>>;

export function defineMessages<const En extends Record<string, string>>(messages: {
  en: En;
  ar: Record<keyof En, string>;
}): Messages<Extract<keyof En, string>> {
  return messages as Messages<Extract<keyof En, string>>;
}

export function format(template: string, values?: Record<string, string | number>): string {
  if (!values) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in values ? String(values[name]) : match,
  );
}

export type Translator<Keys extends string> = (key: Keys, values?: Record<string, string | number>) => string;

export function createTranslator<Keys extends string>(messages: Messages<Keys>, locale: Locale): Translator<Keys> {
  return (key, values) => format(messages[locale][key], values);
}

/** Messages shared by every app: common actions and the API's error codes. */
export const commonMessages = defineMessages({
  en: {
    "common.language": "Language",
    "common.english": "English",
    "common.arabic": "العربية",
    "common.loading": "Loading…",
    "common.retry": "Try again",
    "error.internal_error": "Something went wrong on our side. Try again in a moment.",
    "error.service_unavailable": "Orvia is briefly unavailable. Try again in a moment.",
    "error.bad_request": "That request didn't work. Check it and try again.",
    "error.validation_failed": "Some fields need a second look.",
    "error.unauthorized": "Sign in to continue.",
    "error.forbidden": "You don't have access to this.",
    "error.not_found": "We couldn't find that.",
    "error.conflict": "This changed while you were working on it. Reload to see the latest version.",
    "error.payload_too_large": "That's too large to upload.",
    "error.rate_limited": "Too many requests. Wait a moment, then try again.",
    "error.csrf_invalid": "Your session needs a refresh. Reload the page and try again.",
    "error.unknown": "Something went wrong. Try again.",
  },
  // Arabic copy needs native review before launch.
  ar: {
    "common.language": "اللغة",
    "common.english": "English",
    "common.arabic": "العربية",
    "common.loading": "جارٍ التحميل…",
    "common.retry": "حاول مرة أخرى",
    "error.internal_error": "حدث خطأ من جهتنا. حاول مرة أخرى بعد قليل.",
    "error.service_unavailable": "أورفيا غير متاحة مؤقتًا. حاول مرة أخرى بعد قليل.",
    "error.bad_request": "لم ينجح هذا الطلب. تحقق منه وحاول مرة أخرى.",
    "error.validation_failed": "بعض الحقول تحتاج إلى مراجعة.",
    "error.unauthorized": "سجّل الدخول للمتابعة.",
    "error.forbidden": "ليست لديك صلاحية الوصول إلى هذا.",
    "error.not_found": "لم نعثر على ما تبحث عنه.",
    "error.conflict": "تغيّر هذا أثناء عملك عليه. أعد التحميل لرؤية أحدث نسخة.",
    "error.payload_too_large": "الملف أكبر من المسموح برفعه.",
    "error.rate_limited": "طلبات كثيرة. انتظر قليلًا ثم حاول مرة أخرى.",
    "error.csrf_invalid": "تحتاج جلستك إلى تحديث. أعد تحميل الصفحة وحاول مرة أخرى.",
    "error.unknown": "حدث خطأ. حاول مرة أخرى.",
  },
});

export type CommonKey = keyof (typeof commonMessages)["en"];

/** Message key for an API errorCode, falling back to a generic message for codes the app does not know yet. */
export function errorMessageKey(errorCode: string): CommonKey {
  const key = `error.${errorCode}`;
  return key in commonMessages.en ? (key as CommonKey) : "error.unknown";
}

/** Merge the common messages with an app's own. */
export function withCommon<Keys extends string>(messages: Messages<Keys>): Messages<Keys | CommonKey> {
  return {
    en: { ...commonMessages.en, ...messages.en },
    ar: { ...commonMessages.ar, ...messages.ar },
  };
}
