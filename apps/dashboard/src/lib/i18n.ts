import { defineMessages, withCommon } from "@orvia/i18n";
import { useI18n } from "@orvia/i18n/react";

/** Dashboard UI strings. Arabic copy needs native review before launch. */
export const messages = withCommon(
  defineMessages({
    en: {
      "app.name": "Orvia",
      "nav.approvals": "Approvals",
      "approvals.inbox.title": "Approval inbox",
      "approvals.inbox.empty": "Nothing waiting for you. When your team finishes a draft, it shows up here for you to approve.",
    },
    ar: {
      "app.name": "أورفيا",
      "nav.approvals": "الموافقات",
      "approvals.inbox.title": "صندوق الموافقات",
      "approvals.inbox.empty": "لا شيء بانتظارك. عندما ينتهي فريقك من مسودة، تظهر هنا لتوافق عليها.",
    },
  }),
);

export type MessageKey = keyof (typeof messages)["en"];

/** `const { t, locale, setLocale } = useT()` */
export const useT = () => useI18n<MessageKey>();
