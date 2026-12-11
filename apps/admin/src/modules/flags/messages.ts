import { defineMessages } from "@orvia/i18n";

/** Flags module strings (`flags.*`). One name and description per flag key. Arabic copy needs native review before launch. */
export const flagsMessages = defineMessages("flags", {
  en: {
    title: "Feature flags",
    description: "Switch features on or off for everyone, without a deploy. Every change is recorded.",
    "column.flag": "Feature",
    "column.status": "Status",
    "column.changed": "Last changed",
    "status.on": "On",
    "status.off": "Off",
    "switch.label": "{name} on",
    never: "Never",
    "flag.customer_signup.name": "Customer sign-up",
    "flag.customer_signup.description": "New customers can create an account. Off: sign-up is closed; people already signed up keep signing in.",
  },
  ar: {
    title: "مفاتيح الميزات",
    description: "شغّل الميزات أو أوقفها للجميع دون نشر جديد. يُسجَّل كل تغيير.",
    "column.flag": "الميزة",
    "column.status": "الحالة",
    "column.changed": "آخر تغيير",
    "status.on": "مفعّلة",
    "status.off": "متوقفة",
    "switch.label": "تفعيل {name}",
    never: "لم تتغير بعد",
    "flag.customer_signup.name": "تسجيل العملاء",
    "flag.customer_signup.description": "يمكن للعملاء الجدد إنشاء حساب. عند الإيقاف: يُغلق التسجيل، ويستمر المسجَّلون في تسجيل الدخول.",
  },
});
