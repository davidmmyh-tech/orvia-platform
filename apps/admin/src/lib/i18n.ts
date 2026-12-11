import { defineMessages, type KeysOf } from "@orvia/i18n";
import { createI18n } from "@orvia/i18n/react";
// messages.ts is a module's second public entry (eslint module-boundaries): a leaf file, so
// importing it never puts this file in an import cycle with the module's pages.
import { authMessages } from "@/modules/auth/messages";
import { monitoringMessages } from "@/modules/monitoring/messages";
import { staffMessages } from "@/modules/staff/messages";

/** App shell strings. Arabic copy needs native review before launch. */
const appMessages = defineMessages("app", {
  en: { name: "Orvia Admin" },
  ar: { name: "إدارة أورفيا" },
});

const navMessages = defineMessages("nav", {
  en: { monitoring: "Monitoring", staff: "Staff" },
  ar: { monitoring: "المراقبة", staff: "الفريق الداخلي" },
});

export const { I18nProvider, useT, messages } = createI18n(
  appMessages,
  navMessages,
  authMessages,
  monitoringMessages,
  staffMessages,
);

export type MessageKey = KeysOf<typeof messages>;
