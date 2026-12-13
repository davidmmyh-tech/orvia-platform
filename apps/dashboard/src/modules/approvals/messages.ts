import { defineMessages } from "@orvia/i18n";

/** Approvals module strings (`approvals.*`). Arabic copy needs native review before launch. */
export const approvalsMessages = defineMessages("approvals", {
  en: {
    "inbox.title": "Approval inbox",
    "inbox.empty":
      "Nothing waiting for you. When your team finishes a draft, it shows up here for you to approve.",
  },
  ar: {
    "inbox.title": "صندوق الموافقات",
    "inbox.empty": "لا شيء بانتظارك. عندما ينتهي فريقك من مسودة، تظهر هنا لتوافق عليها.",
  },
});
