import { defineMessages } from "../messages";

/** Words every app uses. Arabic copy needs native review before launch. */
export const commonMessages = defineMessages("common", {
  en: {
    language: "Language",
    english: "English",
    arabic: "العربية",
    loading: "Loading…",
    retry: "Try again",
    cancel: "Cancel",
    done: "Done",
    "theme.dark": "Switch to dark mode",
    "theme.light": "Switch to light mode",
  },
  ar: {
    language: "اللغة",
    english: "English",
    arabic: "العربية",
    loading: "بيحمّل…",
    retry: "جرّب تاني",
    cancel: "إلغاء",
    done: "تم",
    "theme.dark": "حوّل للوضع الداكن",
    "theme.light": "حوّل للوضع الفاتح",
  },
});
