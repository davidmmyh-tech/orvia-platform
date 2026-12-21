import { defineMessages } from "@orvistra/i18n";

/** Workspace module strings (`workspace.*`). Arabic copy needs native review before launch. */
export const workspaceMessages = defineMessages("workspace", {
  en: {
    "home.intro":
      "This is where your marketing team works for {name}. When they finish a draft, you approve it before anything goes out.",
    "none.title": "No workspace yet",
    "none.start": "Start your own account",
    "deleting.title": "Your account is being deleted",
    "deleting.on": "Nobody can work in it. It is deleted on {date}.",
    "deleting.review": "Review or cancel",
    "none.body":
      "You're signed in, but no workspace is open to you. When someone invites you or gives you access, it appears here.",
  },
  ar: {
    "home.intro": "هنا فريق التسويق بتاعك بيشتغل لـ {name}. لما يخلّص مسودة، بتوافق عليها قبل ما أي حاجة تتنشر.",
    "none.title": "لسه مفيش مساحة عمل",
    "none.start": "ابدأ حساب بتاعك",
    "deleting.title": "حسابك بيتحذف",
    "deleting.on": "محدش يقدر يشتغل فيه. هيتحذف يوم {date}.",
    "deleting.review": "راجع أو الغي",
    "none.body":
      "إنت مسجّل دخول، بس مفيش مساحة عمل مفتوحة لك. لما حد يدعوك أو يديك صلاحية، هتظهر هنا.",
  },
});
