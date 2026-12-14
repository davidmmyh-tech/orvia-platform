import { day } from "./shared";
import type { Catalog } from "./types";

/** Invites, members, workspaces and deleting. */
export const accountsEmails = {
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
  export_ready: {
    en: (p) => ({
      subject: "Your Orvia data is ready to download",
      paragraphs: [`Hi ${p.name},`, `The export you asked for is ready: your account's data and every file your workspaces keep, in one ZIP file. You can download it until ${day(p.expiresOn, "en")}. After that it is deleted, and you can ask for a new one.`, "You'll need to sign in to download it."],
      button: { label: "Download your data", link: p.link },
    }),
    ar: (p) => ({
      subject: "بياناتك في أورفيا جاهزة للتنزيل",
      paragraphs: [`مرحبًا ${p.name}،`, `التصدير الذي طلبته جاهز: بيانات حسابك وكل ملف تحتفظ به مساحات عملك، في ملف ZIP واحد. يمكنك تنزيله حتى ${day(p.expiresOn, "ar")}. بعد ذلك يُحذف، ويمكنك طلب تصدير جديد.`, "ستحتاج إلى تسجيل الدخول لتنزيله."],
      button: { label: "تنزيل بياناتك", link: p.link },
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
} satisfies Partial<Catalog>;
