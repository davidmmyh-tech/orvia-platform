import { SUSPENSION_REASON, IGNORE_EN, IGNORE_AR } from "./shared";
import type { Catalog } from "./types";

/** Getting an account back, and accounts staff paused. */
export const recoveryEmails = {
  recovery_confirm: {
    en: (p) => ({
      subject: "Confirm this address for your Orvistra recovery request",
      paragraphs: [
        `Hi ${p.name},`,
        "Confirm this is your address so our team can review your request. The link works for 24 hours.",
        "Once confirmed, we review your answers by hand. You'll hear from us at this address.",
        IGNORE_EN,
      ],
      button: { label: "Confirm this address", link: p.link },
    }),
    ar: (p) => ({
      subject: "أكّد العنوان ده لطلب استعادة حسابك في أورفيسترا",
      paragraphs: [
        `أهلًا ${p.name}،`,
        "أكّد إن العنوان ده بتاعك عشان فريقنا يقدر يراجع طلبك. الرابط شغال لمدة 24 ساعة.",
        "بعد ما تأكده، بنراجع إجاباتك بنفسنا، وهنرد عليك على العنوان ده.",
        IGNORE_AR,
      ],
      button: { label: "أكّد العنوان ده", link: p.link },
    }),
  },
  recovery_requested: {
    en: (p) => ({
      subject: "Someone asked to recover your Orvistra account",
      paragraphs: [
        `Hi ${p.name},`,
        "Someone asked our team to move your Orvistra sign-in to a new email address. Nothing changes for at least 24 hours, and only after our team approves it.",
        "If this was you, there's nothing to do. If it wasn't, sign in and choose This wasn't me, or reply to this email.",
      ],
      button: { label: "Sign in", link: p.link },
    }),
    ar: (p) => ({
      subject: "فيه حد طلب استعادة حسابك في أورفيسترا",
      paragraphs: [
        `أهلًا ${p.name}،`,
        "فيه حد طلب من فريقنا ينقل تسجيل دخولك في أورفيسترا لبريد إلكتروني جديد. مفيش حاجة هتتغيّر قبل 24 ساعة على الأقل، ومش هتتغيّر غير لما فريقنا يوافق.",
        "لو ده إنت، مش محتاج تعمل حاجة. لو مش إنت، سجّل الدخول واختار «مش أنا»، أو رد على الرسالة دي.",
      ],
      button: { label: "سجّل الدخول", link: p.link },
    }),
  },
  recovery_approved: {
    en: (p) => ({
      subject: "Your Orvistra account is yours again",
      paragraphs: [
        `Hi ${p.name},`,
        "We approved your request. Your Orvistra account now signs in with this address. Set a password to get back in. The link works for 24 hours.",
        "Your account, workspaces and team are as they were.",
      ],
      button: { label: "Set a password", link: p.link },
    }),
    ar: (p) => ({
      subject: "حسابك في أورفيسترا رجع لك",
      paragraphs: [
        `أهلًا ${p.name}،`,
        "وافقنا على طلبك. حسابك في أورفيسترا بقى بيسجّل الدخول بالعنوان ده. اختار كلمة مرور عشان ترجع تدخل. الرابط شغال لمدة 24 ساعة.",
        "حسابك ومساحات عملك وفريقك زي ما هم.",
      ],
      button: { label: "اختار كلمة مرور", link: p.link },
    }),
  },
  recovery_not_verified: {
    en: (p) => ({
      subject: "We couldn't verify your Orvistra recovery request",
      paragraphs: [`Hi ${p.name},`, "We reviewed your request and couldn't verify it, so nothing changed.", "If you're a member of an account rather than its owner, ask the owner to invite your new address."],
    }),
    ar: (p) => ({
      subject: "ما قدرناش نتأكد من طلب الاستعادة بتاعك في أورفيسترا",
      paragraphs: [`أهلًا ${p.name}،`, "راجعنا طلبك وما قدرناش نتأكد منه، فمفيش حاجة اتغيّرت.", "لو إنت عضو في حساب ومش مالكه، اطلب من المالك يبعت دعوة لعنوانك الجديد."],
    }),
  },
  account_suspended: {
    en: (p) => ({
      subject: "Your Orvistra account is paused",
      paragraphs: [
        `Hi ${p.name},`,
        `We paused your Orvistra account: ${SUSPENSION_REASON.en[p.reason]} While it's paused, nobody can work in it. You can still export or delete your data.`,
        ...(p.message ? [`A note from our team: ${p.message}`] : []),
        "Reply to this email and we'll help you sort it out.",
      ],
    }),
    ar: (p) => ({
      subject: "وقفنا حسابك في أورفيسترا مؤقتًا",
      paragraphs: [
        `أهلًا ${p.name}،`,
        `وقفنا حسابك في أورفيسترا مؤقتًا: ${SUSPENSION_REASON.ar[p.reason]} طول ما هو واقف، محدش هيقدر يشتغل فيه. لسه تقدر تصدّر بياناتك أو تحذفها.`,
        ...(p.message ? [`ملاحظة من فريقنا: ${p.message}`] : []),
        "رد على الرسالة دي وهنساعدك تحل الموضوع.",
      ],
    }),
  },
  account_suspension_lifted: {
    en: (p) => ({
      subject: "Your Orvistra account is working again",
      paragraphs: [`Hi ${p.name},`, "We lifted the pause on your Orvistra account. You and your team can work in it again."],
    }),
    ar: (p) => ({
      subject: "حسابك في أورفيسترا رجع يشتغل",
      paragraphs: [`أهلًا ${p.name}،`, "رفعنا الإيقاف عن حسابك في أورفيسترا. إنت وفريقك تقدروا تشتغلوا فيه تاني."],
    }),
  },
  owner_email_changed: {
    en: (p) => ({
      subject: "The owner of your Orvistra account changed their email",
      paragraphs: [`Hi ${p.name},`, `${p.ownerName} now signs in to your Orvistra account with a different email. Your access and workspaces are unchanged.`],
    }),
    ar: (p) => ({
      subject: "مالك حسابك في أورفيسترا غيّر بريده الإلكتروني",
      paragraphs: [`أهلًا ${p.name}،`, `${p.ownerName} بقى بيسجّل الدخول لحسابكم في أورفيسترا ببريد مختلف. صلاحياتك ومساحات عملك زي ما هي.`],
    }),
  },
} satisfies Partial<Catalog>;
