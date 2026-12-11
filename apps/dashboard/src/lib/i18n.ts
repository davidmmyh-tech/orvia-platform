import { defineMessages, type KeysOf } from "@orvia/i18n";
import { createI18n } from "@orvia/i18n/react";
// messages.ts is a module's second public entry (eslint module-boundaries): a leaf file, so
// importing it never puts this file in an import cycle with the module's pages.
import { approvalsMessages } from "@/modules/approvals/messages";

/** App shell strings. Arabic copy needs native review before launch. */
const appMessages = defineMessages("app", {
  en: { name: "Orvia" },
  ar: { name: "أورفيا" },
});

const navMessages = defineMessages("nav", {
  en: { approvals: "Approvals" },
  ar: { approvals: "الموافقات" },
});

export const { I18nProvider, useT, messages } = createI18n(appMessages, navMessages, approvalsMessages);

export type MessageKey = KeysOf<typeof messages>;
