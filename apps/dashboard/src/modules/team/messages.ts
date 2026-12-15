import { defineMessages } from "@orvia/i18n";

/** Team module strings (`team.*`); the roles' names and summaries are `roles.*`. Arabic copy needs native review before launch. */
export const teamMessages = defineMessages("team", {
  en: {
    title: "Your team",
    intro:
      "Hire the roles this workspace needs. Hiring costs nothing: credits are used only when a role does work for you, and you approve what it makes.",
    "intro.member": "The roles working for this workspace. The account's owner and admins hire.",
    loadFailed: "Your team did not load.",
    retry: "Try again",
    roles: "Roles",
    hired: "Hired",
    notHired: "Not hired",
    "hired.by": "Hired by {name} on {date}",
    "hired.on": "Hired on {date}",
    hire: "Hire",
    "hire.role": "Hire the {role}",
    letGo: "Let go",
    "letGo.role": "Let the {role} go",
    "analysis.title": "Looking for analysis?",
    "analysis.body": "Ask your team in a campaign's chat. It answers from your brief and the campaign.",
    "analysis.open": "Open campaigns",
  },
  ar: {
    title: "فريقك",
    intro:
      "وظّف الأدوار التي تحتاجها مساحة العمل هذه. التوظيف بلا تكلفة: يُستخدم الرصيد فقط عندما يعمل الدور لك، وأنت توافق على ما يعدّه.",
    "intro.member": "الأدوار التي تعمل لمساحة العمل هذه. يوظّفها مالك الحساب والمشرفون.",
    loadFailed: "لم يُحمّل فريقك.",
    retry: "حاول مرة أخرى",
    roles: "الأدوار",
    hired: "موظَّف",
    notHired: "غير موظَّف",
    "hired.by": "وظّفه {name} في {date}",
    "hired.on": "وُظّف في {date}",
    hire: "توظيف",
    "hire.role": "توظيف {role}",
    letGo: "إنهاء",
    "letGo.role": "إنهاء عمل {role}",
    "analysis.title": "تبحث عن تحليل؟",
    "analysis.body": "اسأل فريقك في محادثة أي حملة. يجيب من ملف نشاطك ومن الحملة.",
    "analysis.open": "افتح الحملات",
  },
});
