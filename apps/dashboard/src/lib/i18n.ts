import { defineMessages, type KeysOf } from "@orvia/i18n";
import { createI18n } from "@orvia/i18n/react";
// messages.ts is a module's second public entry (eslint module-boundaries): a leaf file, so
// importing it never puts this file in an import cycle with the module's pages.
import { approvalsMessages } from "@/modules/approvals/messages";
import { authMessages } from "@/modules/auth/messages";
import { settingsMessages } from "@/modules/settings/messages";
import { workspaceMessages } from "@/modules/workspace/messages";

/** App shell strings. Arabic copy needs native review before launch. */
const appMessages = defineMessages("app", {
  en: { name: "Orvia" },
  ar: { name: "أورفيا" },
});

const navMessages = defineMessages("nav", {
  en: { approvals: "Approvals", profile: "Profile", signOut: "Sign out" },
  ar: { approvals: "الموافقات", profile: "الملف الشخصي", signOut: "تسجيل الخروج" },
});

export const { I18nProvider, useT, messages } = createI18n(appMessages, navMessages, approvalsMessages, authMessages, settingsMessages, workspaceMessages);

export type MessageKey = KeysOf<typeof messages>;
