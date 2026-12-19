import { IGNORE_EN, IGNORE_AR } from "./shared";
import type { Catalog } from "./types";

/** Sign-up, sign-in, passwords and email changes. */
export const signInEmails = {
  verify_email: {
    en: (p) => ({
      subject: "Confirm your email for Orvistra",
      paragraphs: [`Hi ${p.name},`, "Confirm this is your email to finish setting up your Orvistra account. The link works for 24 hours.", IGNORE_EN],
      button: { label: "Confirm my email", link: p.link },
    }),
    ar: (p) => ({
      subject: "أكّد بريدك الإلكتروني في أورفيسترا",
      paragraphs: [`مرحبًا ${p.name}،`, "أكّد أن هذا بريدك الإلكتروني لإكمال إعداد حسابك في أورفيسترا. يعمل الرابط لمدة 24 ساعة.", IGNORE_AR],
      button: { label: "تأكيد بريدي", link: p.link },
    }),
  },
  signup_attempt_existing: {
    en: (p) => ({
      subject: "Someone tried to sign up with your email",
      paragraphs: [
        `Hi ${p.name},`,
        "Someone tried to create an Orvistra account with this email. You already have one, so nothing changed.",
        `To sign in, go to ${p.signInLink}. Forgot your password? Set a new one at ${p.resetLink}.`,
        IGNORE_EN,
      ],
    }),
    ar: (p) => ({
      subject: "حاول أحدهم التسجيل ببريدك الإلكتروني",
      paragraphs: [
        `مرحبًا ${p.name}،`,
        "حاول أحدهم إنشاء حساب في أورفيسترا بهذا البريد. لديك حساب بالفعل، لذلك لم يتغير شيء.",
        `لتسجيل الدخول، انتقل إلى ${p.signInLink}. نسيت كلمة المرور؟ عيّن كلمة جديدة من ${p.resetLink}.`,
        IGNORE_AR,
      ],
    }),
  },
  password_reset: {
    en: (p) => ({
      subject: "Set a new Orvistra password",
      paragraphs: [`Hi ${p.name},`, "Use this link to set a new password. It works for 1 hour.", IGNORE_EN],
      button: { label: "Set a new password", link: p.link },
    }),
    ar: (p) => ({
      subject: "عيّن كلمة مرور جديدة لأورفيسترا",
      paragraphs: [`مرحبًا ${p.name}،`, "استخدم هذا الرابط لتعيين كلمة مرور جديدة. يعمل لمدة ساعة واحدة.", IGNORE_AR],
      button: { label: "تعيين كلمة مرور جديدة", link: p.link },
    }),
  },
  password_changed: {
    en: (p) => ({
      subject: "Your Orvistra password was changed",
      paragraphs: [`Hi ${p.name},`, "Your Orvistra password was just changed.", "If you didn't do this, reply to this email and we'll help you secure your account."],
    }),
    ar: (p) => ({
      subject: "تم تغيير كلمة مرور أورفيسترا",
      paragraphs: [`مرحبًا ${p.name}،`, "تم تغيير كلمة مرور حسابك في أورفيسترا للتو.", "إذا لم تقم بذلك، رد على هذه الرسالة وسنساعدك في تأمين حسابك."],
    }),
  },
  sign_in_blocked: {
    en: (p) => ({
      subject: "We paused sign-in attempts on your Orvistra account",
      paragraphs: [
        `Hi ${p.name},`,
        "There were many wrong passwords for your account from one place, so we paused sign-in from there for 15 minutes. You can still sign in from your usual devices.",
        "If it wasn't you, set a new password to be safe.",
      ],
      button: { label: "Set a new password", link: p.resetLink },
    }),
    ar: (p) => ({
      subject: "أوقفنا محاولات تسجيل الدخول إلى حسابك مؤقتًا",
      paragraphs: [
        `مرحبًا ${p.name}،`,
        "أُدخلت كلمات مرور خاطئة كثيرة لحسابك من مكان واحد، لذلك أوقفنا تسجيل الدخول من هناك لمدة 15 دقيقة. لا يزال بإمكانك تسجيل الدخول من أجهزتك المعتادة.",
        "إذا لم تكن أنت، عيّن كلمة مرور جديدة للاحتياط.",
      ],
      button: { label: "تعيين كلمة مرور جديدة", link: p.resetLink },
    }),
  },
  confirm_email_change: {
    en: (p) => ({
      subject: "Confirm your new email for Orvistra",
      paragraphs: [`Hi ${p.name},`, "Confirm this address to use it for your Orvistra account. The link works for 1 hour.", IGNORE_EN],
      button: { label: "Confirm new email", link: p.link },
    }),
    ar: (p) => ({
      subject: "أكّد بريدك الجديد في أورفيسترا",
      paragraphs: [`مرحبًا ${p.name}،`, "أكّد هذا العنوان لاستخدامه في حسابك في أورفيسترا. يعمل الرابط لمدة ساعة واحدة.", IGNORE_AR],
      button: { label: "تأكيد البريد الجديد", link: p.link },
    }),
  },
  email_change_existing: {
    en: (p) => ({
      subject: "Someone tried to move an Orvistra account to your email",
      paragraphs: [`Hi ${p.name},`, "Someone asked to use this email for another Orvistra account. It already belongs to yours, so nothing changed.", IGNORE_EN],
    }),
    ar: (p) => ({
      subject: "حاول أحدهم نقل حساب في أورفيسترا إلى بريدك",
      paragraphs: [`مرحبًا ${p.name}،`, "طلب أحدهم استخدام هذا البريد لحساب آخر في أورفيسترا. البريد مرتبط بحسابك بالفعل، لذلك لم يتغير شيء.", IGNORE_AR],
    }),
  },
  email_changed: {
    en: (p) => ({
      subject: "Your Orvistra email was changed",
      paragraphs: [`Hi ${p.name},`, "Your Orvistra account now uses a different email, so we won't write to this address again.", "If you didn't do this, reply to this email and we'll help you."],
    }),
    ar: (p) => ({
      subject: "تم تغيير بريدك في أورفيسترا",
      paragraphs: [`مرحبًا ${p.name}،`, "يستخدم حسابك في أورفيسترا الآن بريدًا مختلفًا، لذلك لن نراسل هذا العنوان مجددًا.", "إذا لم تقم بذلك، رد على هذه الرسالة وسنساعدك."],
    }),
  },
} satisfies Partial<Catalog>;
