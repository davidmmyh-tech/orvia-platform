import { defineMessages, type KeysOf } from "@orvia/i18n";
import { createI18n } from "@orvia/i18n/react";
// messages.ts is a module's second public entry (eslint module-boundaries): a leaf file, so
// importing it never puts this file in an import cycle with the module's pages.
import { authMessages } from "@/modules/auth/messages";
import { cmsMessages } from "@/modules/cms/messages";
import { monitoringMessages } from "@/modules/monitoring/messages";
import { staffMessages } from "@/modules/staff/messages";

/** App shell strings. Arabic copy needs native review before launch. */
const appMessages = defineMessages("app", {
  en: { name: "Orvia Admin", brand: "Orvia", area: "Super admin" },
  ar: { name: "إدارة أورفيا", brand: "أورفيا", area: "المشرف العام" },
});

const navMessages = defineMessages("nav", {
  en: { label: "Admin sections", monitoring: "Monitoring", staff: "Staff", content: "Content" },
  ar: { label: "أقسام الإدارة", monitoring: "المراقبة", staff: "الفريق الداخلي", content: "المحتوى" },
});

export const { I18nProvider, useT, messages } = createI18n(
  appMessages,
  navMessages,
  authMessages,
  cmsMessages,
  monitoringMessages,
  staffMessages,
);

export type MessageKey = KeysOf<typeof messages>;
