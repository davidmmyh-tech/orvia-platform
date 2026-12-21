import { day } from "./shared";
import type { Catalog } from "./types";

/** Invites, members, workspaces and deleting. */
export const accountsEmails = {
  invite: {
    en: (p) => ({
      subject: `${p.inviterName} invited you to Orvistra`,
      paragraphs: ["Hi,", `${p.inviterName} invited you to work on ${p.workspaces} in Orvistra. The link works for 7 days.`, "If you weren't expecting this, you can ignore this email."],
      button: { label: "Join", link: p.link },
    }),
    ar: (p) => ({
      subject: `${p.inviterName} بعت لك دعوة لأورفيسترا`,
      paragraphs: ["أهلًا،", `${p.inviterName} بعت لك دعوة تشتغل على ${p.workspaces} في أورفيسترا. الرابط شغال لمدة 7 أيام.`, "لو ما كنتش مستني الدعوة دي، تقدر تتجاهل الرسالة."],
      button: { label: "انضم", link: p.link },
    }),
  },
  member_removed: {
    en: (p) => ({
      subject: "Your access in Orvistra changed",
      paragraphs: [`Hi ${p.name},`, `You no longer have access to ${p.workspaces} in Orvistra. Your own sign-in still works.`, "If you think this is a mistake, ask the person who manages that account."],
    }),
    ar: (p) => ({
      subject: "صلاحياتك في أورفيسترا اتغيّرت",
      paragraphs: [`أهلًا ${p.name}،`, `ما بقاش ليك دخول على ${p.workspaces} في أورفيسترا. تسجيل دخولك لسه شغال.`, "لو شايف إن ده غلط، كلم اللي بيدير الحساب ده."],
    }),
  },
  account_deletion_started: {
    en: (p) => ({
      subject: "Your Orvistra account will be deleted",
      paragraphs: [
        `Hi ${p.name},`,
        `You asked to delete the account with ${p.workspaces}. Nobody can work in it from now on, and it is deleted with all its work on ${day(p.dueAt, "en")}.`,
        p.userGoes ? "Your own Orvistra user is deleted with it." : "Your own Orvistra user stays, because you still manage another account.",
        "Changed your mind? Sign in and cancel the deletion before that date.",
      ],
      button: { label: "Review the deletion", link: p.link },
    }),
    ar: (p) => ({
      subject: "حسابك في أورفيسترا هيتحذف",
      paragraphs: [
        `أهلًا ${p.name}،`,
        `إنت طلبت حذف الحساب اللي فيه ${p.workspaces}. من دلوقتي محدش هيقدر يشتغل فيه، وهيتحذف بكل الشغل اللي فيه يوم ${day(p.dueAt, "ar")}.`,
        p.userGoes ? "المستخدم بتاعك في أورفيسترا هيتحذف معاه." : "المستخدم بتاعك في أورفيسترا هيفضل موجود، عشان لسه بتدير حساب تاني.",
        "غيّرت رأيك؟ سجّل الدخول وألغي الحذف قبل التاريخ ده.",
      ],
      button: { label: "راجع الحذف", link: p.link },
    }),
  },
  account_deletion_canceled: {
    en: (p) => ({
      subject: "An Orvistra account you work in is back",
      paragraphs: [`Hi ${p.name},`, `The account with ${p.workspaces} is no longer being deleted. You can work in it again, as before.`],
    }),
    ar: (p) => ({
      subject: "حساب بتشتغل فيه في أورفيسترا رجع",
      paragraphs: [`أهلًا ${p.name}،`, `الحساب اللي فيه ${p.workspaces} ما بقاش هيتحذف. تقدر تشتغل فيه تاني زي الأول.`],
    }),
  },
  export_ready: {
    en: (p) => ({
      subject: "Your Orvistra data is ready to download",
      paragraphs: [`Hi ${p.name},`, `The export you asked for is ready: your account's data and every file your workspaces keep, in one ZIP file. You can download it until ${day(p.expiresOn, "en")}. After that it is deleted, and you can ask for a new one.`, "You'll need to sign in to download it."],
      button: { label: "Download your data", link: p.link },
    }),
    ar: (p) => ({
      subject: "بياناتك في أورفيسترا جاهزة للتنزيل",
      paragraphs: [`أهلًا ${p.name}،`, `النسخة اللي طلبتها جاهزة: بيانات حسابك وكل الملفات اللي في مساحات عملك، في ملف ZIP واحد. تقدر تنزّلها لحد ${day(p.expiresOn, "ar")}. بعد كده هتتحذف، وتقدر تطلب نسخة جديدة.`, "هتحتاج تسجّل الدخول عشان تنزّلها."],
      button: { label: "نزّل بياناتك", link: p.link },
    }),
  },
  account_deleted: {
    en: (p) => ({
      subject: "An Orvistra account was deleted",
      paragraphs: [`Hi ${p.name},`, `The account with ${p.workspaces} was deleted with all its work, as its owner asked. You no longer have access to it.`],
    }),
    ar: (p) => ({
      subject: "حساب في أورفيسترا اتحذف",
      paragraphs: [`أهلًا ${p.name}،`, `الحساب اللي فيه ${p.workspaces} اتحذف بكل الشغل اللي فيه، زي ما مالكه طلب. ما بقاش ليك دخول عليه.`],
    }),
  },
  user_deleted: {
    en: (p) => ({
      subject: "Your Orvistra user was deleted",
      paragraphs: [`Hi ${p.name},`, "Your Orvistra user and sign-in were deleted, as you asked. This is the last email we send to this address.", "Thank you for working with us."],
    }),
    ar: (p) => ({
      subject: "المستخدم بتاعك في أورفيسترا اتحذف",
      paragraphs: [`أهلًا ${p.name}،`, "المستخدم بتاعك وتسجيل دخولك في أورفيسترا اتحذفوا زي ما طلبت. دي آخر رسالة هنبعتها على البريد ده.", "شكرًا إنك اشتغلت معانا."],
    }),
  },
  workspace_deleted: {
    en: (p) => ({
      subject: "A workspace you used in Orvistra was deleted",
      paragraphs: [`Hi ${p.name},`, `Someone who manages the account deleted ${p.workspace}, with its work, so you no longer have access to it. Your other workspaces and your sign-in are unchanged.`, "If you think this is a mistake, ask the person who manages that account."],
    }),
    ar: (p) => ({
      subject: "مساحة عمل كنت بتستخدمها في أورفيسترا اتحذفت",
      paragraphs: [`أهلًا ${p.name}،`, `حد من اللي بيديروا الحساب حذف ${p.workspace} بكل الشغل اللي فيها، فما بقاش ليك دخول عليها. مساحات عملك التانية وتسجيل دخولك زي ما هم.`, "لو شايف إن ده غلط، كلم اللي بيدير الحساب ده."],
    }),
  },
  role_changed: {
    en: (p) => ({
      subject: p.role === "admin" ? "You now help manage an Orvistra account" : "Your role in an Orvistra account changed",
      paragraphs:
        p.role === "admin"
          ? [`Hi ${p.name},`, `${p.fromName} made you an admin of their Orvistra account. You can now invite people, choose who opens which workspace, and add or rename workspaces.`]
          : [`Hi ${p.name},`, `${p.fromName} made you a member of their Orvistra account. You keep every workspace you had, until someone who manages the account changes them.`],
    }),
    ar: (p) => ({
      subject: p.role === "admin" ? "بقيت بتساعد في إدارة حساب في أورفيسترا" : "دورك في حساب في أورفيسترا اتغيّر",
      paragraphs:
        p.role === "admin"
          ? [`أهلًا ${p.name}،`, `${p.fromName} خلّاك مسؤول في الحساب بتاعه في أورفيسترا. تقدر دلوقتي تدعي ناس، وتختار مين يفتح أنهي مساحة عمل، وتضيف مساحات عمل أو تغيّر أساميها.`]
          : [`أهلًا ${p.name}،`, `${p.fromName} خلّاك عضو في الحساب بتاعه في أورفيسترا. كل مساحات العمل اللي كانت معاك هتفضل معاك، لحد ما اللي بيدير الحساب يغيّرها.`],
    }),
  },
} satisfies Partial<Catalog>;
