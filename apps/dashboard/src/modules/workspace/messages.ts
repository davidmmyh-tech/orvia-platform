import { defineMessages } from "@orvia/i18n";

/** Workspace module strings (`workspace.*`). Arabic copy needs native review before launch. */
export const workspaceMessages = defineMessages("workspace", {
  en: {
    "home.intro":
      "This is where your marketing team works for {name}. When they finish a draft, it waits in Approvals for you.",
    "home.approvals": "Open approvals",
    "none.title": "No workspace yet",
    "none.start": "Start your own account",
    "deleting.title": "Your account is being deleted",
    "deleting.on": "Nobody can work in it. It is deleted on {date}.",
    "deleting.review": "Review or cancel",
    "none.body":
      "You're signed in, but no workspace is open to you. When someone invites you or gives you access, it appears here.",
  },
  ar: {
    "home.intro": "هنا يعمل فريق التسويق لصالح {name}. عندما ينتهي من مسودة، تنتظرك في الموافقات.",
    "home.approvals": "افتح الموافقات",
    "none.title": "لا توجد مساحة عمل بعد",
    "none.start": "ابدأ حسابك الخاص",
    "deleting.title": "حسابك قيد الحذف",
    "deleting.on": "لا يمكن لأحد العمل فيه. يُحذف في {date}.",
    "deleting.review": "مراجعة أو إلغاء",
    "none.body":
      "أنت مسجّل الدخول، لكن لا توجد مساحة عمل متاحة لك. عندما يدعوك أحد أو يمنحك الوصول، ستظهر هنا.",
  },
});
