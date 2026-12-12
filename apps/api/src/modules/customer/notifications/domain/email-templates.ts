import type { Locale } from "../../../../generated/prisma/enums";

/**
 * Customer emails, in English and Arabic. The one place the backend writes display text
 * (customer-accounts/README.md, Emails). Arabic copy needs native review before launch.
 * Voice: calm, clear, in control.
 */
export type EmailParams = {
  verify_email: { name: string; link: string };
  signup_attempt_existing: { name: string; signInLink: string; resetLink: string };
  password_reset: { name: string; link: string };
  password_changed: { name: string };
  sign_in_blocked: { name: string; resetLink: string };
  confirm_email_change: { name: string; link: string };
  email_change_existing: { name: string };
  email_changed: { name: string };
  /** `workspaces`: the names the invite gives, joined for display. */
  invite: { inviterName: string; workspaces: string; link: string };
  member_removed: { name: string; workspaces: string };
  role_changed: { name: string; fromName: string; role: "admin" | "member" };
  workspace_deleted: { name: string; workspace: string };
  /** To the owner who asked. `workspaces`: the account's workspace names, joined. `dueAt`: ISO date. `userGoes`: their user goes with it. */
  account_deletion_started: { name: string; workspaces: string; dueAt: string; userGoes: boolean; link: string };
  account_deletion_canceled: { name: string; workspaces: string };
  account_deleted: { name: string; workspaces: string };
  user_deleted: { name: string };
};

const day = (iso: string, locale: Locale) => new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "UTC" }).format(new Date(iso));

export type EmailTemplate = keyof EmailParams;

/** One email to send: which template, to whom, in which language, with its values. */
export type EmailMessage = { [K in EmailTemplate]: { template: K; to: string; locale: Locale; params: EmailParams[K] } }[EmailTemplate];

type Copy = { subject: string; paragraphs: string[]; button?: { label: string; link: string } };
type Catalog = { [K in EmailTemplate]: Record<Locale, (p: EmailParams[K]) => Copy> };

const IGNORE_EN = "If this wasn't you, you can ignore this email.";
const IGNORE_AR = "إذا لم تكن أنت، يمكنك تجاهل هذه الرسالة.";

const catalog: Catalog = {
  verify_email: {
    en: (p) => ({
      subject: "Confirm your email for Orvia",
      paragraphs: [`Hi ${p.name},`, "Confirm this is your email to finish setting up your Orvia account. The link works for 24 hours.", IGNORE_EN],
      button: { label: "Confirm my email", link: p.link },
    }),
    ar: (p) => ({
      subject: "أكّد بريدك الإلكتروني في أورفيا",
      paragraphs: [`مرحبًا ${p.name}،`, "أكّد أن هذا بريدك الإلكتروني لإكمال إعداد حسابك في أورفيا. يعمل الرابط لمدة 24 ساعة.", IGNORE_AR],
      button: { label: "تأكيد بريدي", link: p.link },
    }),
  },
  signup_attempt_existing: {
    en: (p) => ({
      subject: "Someone tried to sign up with your email",
      paragraphs: [
        `Hi ${p.name},`,
        "Someone tried to create an Orvia account with this email. You already have one, so nothing changed.",
        `To sign in, go to ${p.signInLink}. Forgot your password? Set a new one at ${p.resetLink}.`,
        IGNORE_EN,
      ],
    }),
    ar: (p) => ({
      subject: "حاول أحدهم التسجيل ببريدك الإلكتروني",
      paragraphs: [
        `مرحبًا ${p.name}،`,
        "حاول أحدهم إنشاء حساب في أورفيا بهذا البريد. لديك حساب بالفعل، لذلك لم يتغير شيء.",
        `لتسجيل الدخول، انتقل إلى ${p.signInLink}. نسيت كلمة المرور؟ عيّن كلمة جديدة من ${p.resetLink}.`,
        IGNORE_AR,
      ],
    }),
  },
  password_reset: {
    en: (p) => ({
      subject: "Set a new Orvia password",
      paragraphs: [`Hi ${p.name},`, "Use this link to set a new password. It works for 1 hour.", IGNORE_EN],
      button: { label: "Set a new password", link: p.link },
    }),
    ar: (p) => ({
      subject: "عيّن كلمة مرور جديدة لأورفيا",
      paragraphs: [`مرحبًا ${p.name}،`, "استخدم هذا الرابط لتعيين كلمة مرور جديدة. يعمل لمدة ساعة واحدة.", IGNORE_AR],
      button: { label: "تعيين كلمة مرور جديدة", link: p.link },
    }),
  },
  password_changed: {
    en: (p) => ({
      subject: "Your Orvia password was changed",
      paragraphs: [`Hi ${p.name},`, "Your Orvia password was just changed.", "If you didn't do this, reply to this email and we'll help you secure your account."],
    }),
    ar: (p) => ({
      subject: "تم تغيير كلمة مرور أورفيا",
      paragraphs: [`مرحبًا ${p.name}،`, "تم تغيير كلمة مرور حسابك في أورفيا للتو.", "إذا لم تقم بذلك، رد على هذه الرسالة وسنساعدك في تأمين حسابك."],
    }),
  },
  sign_in_blocked: {
    en: (p) => ({
      subject: "We paused sign-in attempts on your Orvia account",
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
      subject: "Confirm your new email for Orvia",
      paragraphs: [`Hi ${p.name},`, "Confirm this address to use it for your Orvia account. The link works for 1 hour.", IGNORE_EN],
      button: { label: "Confirm new email", link: p.link },
    }),
    ar: (p) => ({
      subject: "أكّد بريدك الجديد في أورفيا",
      paragraphs: [`مرحبًا ${p.name}،`, "أكّد هذا العنوان لاستخدامه في حسابك في أورفيا. يعمل الرابط لمدة ساعة واحدة.", IGNORE_AR],
      button: { label: "تأكيد البريد الجديد", link: p.link },
    }),
  },
  email_change_existing: {
    en: (p) => ({
      subject: "Someone tried to move an Orvia account to your email",
      paragraphs: [`Hi ${p.name},`, "Someone asked to use this email for another Orvia account. It already belongs to yours, so nothing changed.", IGNORE_EN],
    }),
    ar: (p) => ({
      subject: "حاول أحدهم نقل حساب في أورفيا إلى بريدك",
      paragraphs: [`مرحبًا ${p.name}،`, "طلب أحدهم استخدام هذا البريد لحساب آخر في أورفيا. البريد مرتبط بحسابك بالفعل، لذلك لم يتغير شيء.", IGNORE_AR],
    }),
  },
  email_changed: {
    en: (p) => ({
      subject: "Your Orvia email was changed",
      paragraphs: [`Hi ${p.name},`, "Your Orvia account now uses a different email, so we won't write to this address again.", "If you didn't do this, reply to this email and we'll help you."],
    }),
    ar: (p) => ({
      subject: "تم تغيير بريدك في أورفيا",
      paragraphs: [`مرحبًا ${p.name}،`, "يستخدم حسابك في أورفيا الآن بريدًا مختلفًا، لذلك لن نراسل هذا العنوان مجددًا.", "إذا لم تقم بذلك، رد على هذه الرسالة وسنساعدك."],
    }),
  },
  invite: {
    en: (p) => ({
      subject: `${p.inviterName} invited you to Orvia`,
      paragraphs: ["Hi,", `${p.inviterName} invited you to work on ${p.workspaces} in Orvia. The link works for 7 days.`, "If you weren't expecting this, you can ignore this email."],
      button: { label: "Join", link: p.link },
    }),
    ar: (p) => ({
      subject: `دعاك ${p.inviterName} إلى أورفيا`,
      paragraphs: ["مرحبًا،", `دعاك ${p.inviterName} للعمل على ${p.workspaces} في أورفيا. يعمل الرابط لمدة 7 أيام.`, "إذا لم تكن تتوقع هذه الدعوة، يمكنك تجاهل هذه الرسالة."],
      button: { label: "انضمام", link: p.link },
    }),
  },
  member_removed: {
    en: (p) => ({
      subject: "Your access in Orvia changed",
      paragraphs: [`Hi ${p.name},`, `You no longer have access to ${p.workspaces} in Orvia. Your own sign-in still works.`, "If you think this is a mistake, ask the person who manages that account."],
    }),
    ar: (p) => ({
      subject: "تغيّر وصولك في أورفيا",
      paragraphs: [`مرحبًا ${p.name}،`, `لم يعد لديك وصول إلى ${p.workspaces} في أورفيا. يبقى تسجيل دخولك يعمل.`, "إذا كنت تظن أن هذا خطأ، تواصل مع من يدير ذلك الحساب."],
    }),
  },
  account_deletion_started: {
    en: (p) => ({
      subject: "Your Orvia account will be deleted",
      paragraphs: [
        `Hi ${p.name},`,
        `You asked to delete the account with ${p.workspaces}. Nobody can work in it from now on, and it is deleted with all its work on ${day(p.dueAt, "en")}.`,
        p.userGoes ? "Your own Orvia user is deleted with it." : "Your own Orvia user stays, because you still manage another account.",
        "Changed your mind? Sign in and cancel the deletion before that date.",
      ],
      button: { label: "Review the deletion", link: p.link },
    }),
    ar: (p) => ({
      subject: "سيُحذف حسابك في أورفيا",
      paragraphs: [
        `مرحبًا ${p.name}،`,
        `طلبت حذف الحساب الذي يضم ${p.workspaces}. لا يمكن لأحد العمل فيه من الآن، وسيُحذف مع كل عمله في ${day(p.dueAt, "ar")}.`,
        p.userGoes ? "سيُحذف مستخدمك في أورفيا معه." : "يبقى مستخدمك في أورفيا، لأنك ما زلت تدير حسابًا آخر.",
        "غيّرت رأيك؟ سجّل الدخول وألغِ الحذف قبل ذلك التاريخ.",
      ],
      button: { label: "مراجعة الحذف", link: p.link },
    }),
  },
  account_deletion_canceled: {
    en: (p) => ({
      subject: "An Orvia account you work in is back",
      paragraphs: [`Hi ${p.name},`, `The account with ${p.workspaces} is no longer being deleted. You can work in it again, as before.`],
    }),
    ar: (p) => ({
      subject: "عاد حساب تعمل فيه في أورفيا",
      paragraphs: [`مرحبًا ${p.name}،`, `لم يعد الحساب الذي يضم ${p.workspaces} قيد الحذف. يمكنك العمل فيه مجددًا كما كان.`],
    }),
  },
  account_deleted: {
    en: (p) => ({
      subject: "An Orvia account was deleted",
      paragraphs: [`Hi ${p.name},`, `The account with ${p.workspaces} was deleted with all its work, as its owner asked. You no longer have access to it.`],
    }),
    ar: (p) => ({
      subject: "حُذف حساب في أورفيا",
      paragraphs: [`مرحبًا ${p.name}،`, `حُذف الحساب الذي يضم ${p.workspaces} مع كل عمله، كما طلب مالكه. لم يعد لديك وصول إليه.`],
    }),
  },
  user_deleted: {
    en: (p) => ({
      subject: "Your Orvia user was deleted",
      paragraphs: [`Hi ${p.name},`, "Your Orvia user and sign-in were deleted, as you asked. This is the last email we send to this address.", "Thank you for working with us."],
    }),
    ar: (p) => ({
      subject: "حُذف مستخدمك في أورفيا",
      paragraphs: [`مرحبًا ${p.name}،`, "حُذف مستخدمك وتسجيل دخولك في أورفيا كما طلبت. هذه آخر رسالة نرسلها إلى هذا البريد.", "شكرًا لعملك معنا."],
    }),
  },
  workspace_deleted: {
    en: (p) => ({
      subject: "A workspace you used in Orvia was deleted",
      paragraphs: [`Hi ${p.name},`, `Someone who manages the account deleted ${p.workspace}, with its work, so you no longer have access to it. Your other workspaces and your sign-in are unchanged.`, "If you think this is a mistake, ask the person who manages that account."],
    }),
    ar: (p) => ({
      subject: "حُذفت مساحة عمل كنت تستخدمها في أورفيا",
      paragraphs: [`مرحبًا ${p.name}،`, `حذف أحد من يديرون الحساب ${p.workspace} مع عملها، فلم يعد لديك وصول إليها. تبقى مساحات عملك الأخرى وتسجيل دخولك كما هي.`, "إذا كنت تظن أن هذا خطأ، تواصل مع من يدير ذلك الحساب."],
    }),
  },
  role_changed: {
    en: (p) => ({
      subject: p.role === "admin" ? "You now help manage an Orvia account" : "Your role in an Orvia account changed",
      paragraphs:
        p.role === "admin"
          ? [`Hi ${p.name},`, `${p.fromName} made you an admin of their Orvia account. You can now invite people, choose who opens which workspace, and add or rename workspaces.`]
          : [`Hi ${p.name},`, `${p.fromName} made you a member of their Orvia account. You keep every workspace you had, until someone who manages the account changes them.`],
    }),
    ar: (p) => ({
      subject: p.role === "admin" ? "أصبحت تساعد في إدارة حساب في أورفيا" : "تغيّر دورك في حساب في أورفيا",
      paragraphs:
        p.role === "admin"
          ? [`مرحبًا ${p.name}،`, `جعلك ${p.fromName} مسؤولًا في حسابه في أورفيا. يمكنك الآن دعوة الأشخاص، واختيار من يفتح كل مساحة عمل، وإضافة مساحات العمل وتسميتها.`]
          : [`مرحبًا ${p.name}،`, `جعلك ${p.fromName} عضوًا في حسابه في أورفيا. تحتفظ بكل مساحات العمل التي كانت لديك، حتى يغيّرها من يدير الحساب.`],
    }),
  },
};

/** From packages/brand/src/tokens.css (emails cannot load CSS variables): ink, body text, blue, control radius. */
const BRAND = { ink: "#0f1222", body: "#3a3f55", blue: "#2f5bff", onBlue: "#ffffff", radius: "10px" };
const FONT = (locale: Locale) => (locale === "ar" ? "'IBM Plex Sans Arabic',Arial,sans-serif" : "Inter,Arial,sans-serif");

const escapeHtml = (value: string) =>
  value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;");

/** Subject, HTML and plain text of one email. Values are escaped; Arabic is laid out right to left. */
export function renderEmail(message: Pick<EmailMessage, "template" | "locale" | "params">): { subject: string; html: string; text: string } {
  const build = catalog[message.template][message.locale] as (params: EmailMessage["params"]) => Copy;
  const copy = build(message.params);
  const dir = message.locale === "ar" ? "rtl" : "ltr";

  const paragraphs = copy.paragraphs.map((line) => `<p style="margin:0 0 16px">${escapeHtml(line)}</p>`);
  const button = copy.button
    ? `<p style="margin:24px 0"><a href="${escapeHtml(copy.button.link)}" style="background:${BRAND.blue};color:${BRAND.onBlue};padding:12px 20px;border-radius:${BRAND.radius};text-decoration:none;display:inline-block">${escapeHtml(copy.button.label)}</a></p>`
    : "";
  const html = `<!doctype html><html lang="${message.locale}" dir="${dir}"><body style="font-family:${FONT(message.locale)};font-size:16px;line-height:1.5;color:${BRAND.body}"><div style="max-width:560px;margin:0 auto;padding:24px">${paragraphs[0] ?? ""}${paragraphs.slice(1, 2).join("")}${button}${paragraphs.slice(2).join("")}</div></body></html>`;

  const lines = [...copy.paragraphs.slice(0, 2), ...(copy.button ? [`${copy.button.label}: ${copy.button.link}`] : []), ...copy.paragraphs.slice(2)];
  return { subject: copy.subject, html, text: lines.join("\n\n") };
}
