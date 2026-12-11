import { defineMessages } from "@orvia/i18n";

/** Workspace module strings (`workspace.*`). Arabic copy needs native review before launch. */
export const workspaceMessages = defineMessages("workspace", {
  en: {
    "home.intro": "This is where your marketing team works for {name}. When they finish a draft, it waits in Approvals for you.",
    "home.approvals": "Open approvals",
  },
  ar: {
    "home.intro": "هنا يعمل فريق التسويق لصالح {name}. عندما ينتهي من مسودة، تنتظرك في الموافقات.",
    "home.approvals": "افتح الموافقات",
  },
});
