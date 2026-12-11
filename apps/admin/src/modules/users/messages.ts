import { defineMessages } from "@orvia/i18n";

/** Users module strings (`users.*`). Arabic copy needs native review before launch. */
export const usersMessages = defineMessages("users", {
  en: {
    "pending.title": "Pending sign-ups",
    "pending.description":
      "Sign-ups still waiting for their email link. Search by the exact email to verify one by hand, for a customer whose email never arrived.",
    "pending.email": "Email",
    "pending.search": "Search",
    "pending.empty": "No sign-ups are waiting for {email}. It may be verified already, or the link expired.",
    "pending.start": "Enter an email to see its sign-ups.",
    "pending.column.person": "Person",
    "pending.column.business": "Business",
    "pending.column.created": "Signed up",
    "pending.column.expires": "Link expires",
    "pending.column.action": "Action",

    "verify.open": "Verify",
    "verify.title": "Verify {email} by hand?",
    "verify.warning":
      "Only verify after confirming another way that this person owns the address, for example they wrote to support from it. Verifying someone else's attempt hands them this email.",
    "verify.details": "This creates {name}'s account and the workspace {business}. They then sign in with the password they chose. Other sign-ups for this email are removed.",
    "verify.submit": "Verify sign-up",
    "verify.done": "Verified. {email} can sign in now.",
  },
  ar: {
    "pending.title": "التسجيلات المعلّقة",
    "pending.description": "تسجيلات لا تزال بانتظار رابط البريد. ابحث بالبريد الإلكتروني الكامل لتأكيد أحدها يدويًا، لعميل لم تصله الرسالة.",
    "pending.email": "البريد الإلكتروني",
    "pending.search": "بحث",
    "pending.empty": "لا توجد تسجيلات بانتظار {email}. ربما تم تأكيده بالفعل، أو انتهت صلاحية الرابط.",
    "pending.start": "أدخل بريدًا إلكترونيًا لعرض تسجيلاته.",
    "pending.column.person": "الشخص",
    "pending.column.business": "النشاط التجاري",
    "pending.column.created": "تاريخ التسجيل",
    "pending.column.expires": "انتهاء الرابط",
    "pending.column.action": "الإجراء",

    "verify.open": "تأكيد",
    "verify.title": "تأكيد {email} يدويًا؟",
    "verify.warning":
      "لا تؤكد إلا بعد التحقق بطريقة أخرى من أن هذا الشخص يملك العنوان، مثلًا إذا راسل الدعم منه. تأكيد محاولة شخص آخر يمنحه هذا البريد.",
    "verify.details": "سيُنشئ هذا حساب {name} ومساحة العمل {business}. بعدها يسجّل الدخول بكلمة المرور التي اختارها. وتُحذف التسجيلات الأخرى لهذا البريد.",
    "verify.submit": "تأكيد التسجيل",
    "verify.done": "تم التأكيد. يمكن لـ {email} تسجيل الدخول الآن.",
  },
});
