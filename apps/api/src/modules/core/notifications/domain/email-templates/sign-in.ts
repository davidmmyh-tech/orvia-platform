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
      paragraphs: [`أهلًا ${p.name}،`, "أكّد إن ده بريدك الإلكتروني عشان تكمّل إعداد حسابك في أورفيسترا. الرابط شغال لمدة 24 ساعة.", IGNORE_AR],
      button: { label: "أكّد بريدي", link: p.link },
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
      subject: "فيه حد حاول يسجّل ببريدك الإلكتروني",
      paragraphs: [
        `أهلًا ${p.name}،`,
        "فيه حد حاول يعمل حساب في أورفيسترا بالبريد ده. إنت عندك حساب فعلًا، فمفيش حاجة اتغيّرت.",
        `عشان تسجّل الدخول، ادخل على ${p.signInLink}. نسيت كلمة المرور؟ اختار واحدة جديدة من ${p.resetLink}.`,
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
      subject: "اختار كلمة مرور جديدة لأورفيسترا",
      paragraphs: [`أهلًا ${p.name}،`, "استخدم الرابط ده عشان تختار كلمة مرور جديدة. شغال لمدة ساعة واحدة.", IGNORE_AR],
      button: { label: "اختار كلمة مرور جديدة", link: p.link },
    }),
  },
  password_changed: {
    en: (p) => ({
      subject: "Your Orvistra password was changed",
      paragraphs: [`Hi ${p.name},`, "Your Orvistra password was just changed.", "If you didn't do this, reply to this email and we'll help you secure your account."],
    }),
    ar: (p) => ({
      subject: "كلمة المرور بتاعتك في أورفيسترا اتغيّرت",
      paragraphs: [`أهلًا ${p.name}،`, "كلمة مرور حسابك في أورفيسترا اتغيّرت من لحظات.", "لو مش إنت اللي غيّرتها، رد على الرسالة دي وهنساعدك تأمّن حسابك."],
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
      subject: "وقفنا محاولات تسجيل الدخول لحسابك مؤقتًا",
      paragraphs: [
        `أهلًا ${p.name}،`,
        "اتكتبت كلمات مرور غلط كتير لحسابك من مكان واحد، فوقفنا تسجيل الدخول من هناك لمدة 15 دقيقة. لسه تقدر تسجّل الدخول من أجهزتك المعتادة.",
        "لو ده مش إنت، اختار كلمة مرور جديدة للاحتياط.",
      ],
      button: { label: "اختار كلمة مرور جديدة", link: p.resetLink },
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
      paragraphs: [`أهلًا ${p.name}،`, "أكّد العنوان ده عشان تستخدمه في حسابك في أورفيسترا. الرابط شغال لمدة ساعة واحدة.", IGNORE_AR],
      button: { label: "أكّد البريد الجديد", link: p.link },
    }),
  },
  email_change_existing: {
    en: (p) => ({
      subject: "Someone tried to move an Orvistra account to your email",
      paragraphs: [`Hi ${p.name},`, "Someone asked to use this email for another Orvistra account. It already belongs to yours, so nothing changed.", IGNORE_EN],
    }),
    ar: (p) => ({
      subject: "فيه حد حاول ينقل حساب في أورفيسترا لبريدك",
      paragraphs: [`أهلًا ${p.name}،`, "فيه حد طلب يستخدم البريد ده لحساب تاني في أورفيسترا. البريد مربوط بحسابك فعلًا، فمفيش حاجة اتغيّرت.", IGNORE_AR],
    }),
  },
  email_changed: {
    en: (p) => ({
      subject: "Your Orvistra email was changed",
      paragraphs: [`Hi ${p.name},`, "Your Orvistra account now uses a different email, so we won't write to this address again.", "If you didn't do this, reply to this email and we'll help you."],
    }),
    ar: (p) => ({
      subject: "بريدك في أورفيسترا اتغيّر",
      paragraphs: [`أهلًا ${p.name}،`, "حسابك في أورفيسترا بقى بيستخدم بريد مختلف، فمش هنبعت على العنوان ده تاني.", "لو مش إنت اللي عملت ده، رد على الرسالة دي وهنساعدك."],
    }),
  },
} satisfies Partial<Catalog>;
