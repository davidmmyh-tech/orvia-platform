import { defineMessages } from "@orvia/i18n";

/** Auth module strings (`auth.*`). Arabic copy needs native review before launch. */
export const authMessages = defineMessages("auth", {
  en: {
    "signIn.title": "Sign in to Orvia Admin",
    "signIn.username": "Username",
    "signIn.password": "Password",
    "signIn.submit": "Sign in",
    "signIn.submitting": "Signing in…",
    "signIn.help": "Forgot your password? Ask an admin to set a new one.",
    signOut: "Sign out",
    "setup.title": "Set up Orvia Admin",
    "setup.intro": "Create the first admin account. You'll use it to add the rest of your team.",
    "setup.token": "Setup token",
    "setup.tokenHint": "The SETUP_TOKEN value set on the API server.",
    "setup.displayName": "Your name",
    "setup.username": "Username",
    "setup.usernameHint": "3 to 32 characters: a-z, 0-9, dot, dash or underscore.",
    "setup.password": "Password",
    "setup.passwordHint":
      "At least 12 characters. It can't be recovered, only reset on the server.",
    "setup.confirmPassword": "Confirm password",
    "setup.submit": "Create admin account",
    "setup.submitting": "Creating account…",
    "setup.closed":
      "Setup isn't open on this server. Set SETUP_TOKEN on the API and restart it, or create the first admin with the staff:create command.",
  },
  ar: {
    "signIn.title": "تسجيل الدخول إلى إدارة أورفيا",
    "signIn.username": "اسم المستخدم",
    "signIn.password": "كلمة المرور",
    "signIn.submit": "تسجيل الدخول",
    "signIn.submitting": "جارٍ تسجيل الدخول…",
    "signIn.help": "نسيت كلمة المرور؟ اطلب من أحد المسؤولين تعيين كلمة جديدة.",
    signOut: "تسجيل الخروج",
    "setup.title": "إعداد إدارة أورفيا",
    "setup.intro": "أنشئ أول حساب مسؤول. ستستخدمه لإضافة بقية فريقك.",
    "setup.token": "رمز الإعداد",
    "setup.tokenHint": "قيمة SETUP_TOKEN المعيّنة على خادم الواجهة البرمجية.",
    "setup.displayName": "اسمك",
    "setup.username": "اسم المستخدم",
    "setup.usernameHint": "من 3 إلى 32 حرفًا: a-z و0-9 والنقطة والشرطة والشرطة السفلية.",
    "setup.password": "كلمة المرور",
    "setup.passwordHint":
      "12 حرفًا على الأقل. لا يمكن استرجاعها، يمكن فقط إعادة تعيينها على الخادم.",
    "setup.confirmPassword": "تأكيد كلمة المرور",
    "setup.submit": "إنشاء حساب المسؤول",
    "setup.submitting": "جارٍ إنشاء الحساب…",
    "setup.closed":
      "الإعداد غير متاح على هذا الخادم. عيّن SETUP_TOKEN على الواجهة البرمجية وأعد تشغيلها، أو أنشئ أول مسؤول بالأمر staff:create.",
  },
});
