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
      subject: "أكّد هذا العنوان لطلب الاستعادة في أورفيسترا",
      paragraphs: [
        `مرحبًا ${p.name}،`,
        "أكّد أن هذا عنوانك ليراجع فريقنا طلبك. يعمل الرابط لمدة 24 ساعة.",
        "بعد التأكيد، نراجع إجاباتك يدويًا، وسنراسلك على هذا العنوان.",
        IGNORE_AR,
      ],
      button: { label: "تأكيد هذا العنوان", link: p.link },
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
      subject: "طلب أحدهم استعادة حسابك في أورفيسترا",
      paragraphs: [
        `مرحبًا ${p.name}،`,
        "طلب أحدهم من فريقنا نقل تسجيل دخولك في أورفيسترا إلى بريد إلكتروني جديد. لن يتغير شيء قبل 24 ساعة على الأقل، ولا يتغير إلا بعد موافقة فريقنا.",
        "إذا كنت أنت، فلا شيء عليك. وإن لم تكن أنت، سجّل الدخول واختر «لست أنا»، أو رد على هذه الرسالة.",
      ],
      button: { label: "تسجيل الدخول", link: p.link },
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
      subject: "عاد حسابك في أورفيسترا إليك",
      paragraphs: [
        `مرحبًا ${p.name}،`,
        "وافقنا على طلبك. يسجّل حسابك في أورفيسترا الدخول الآن بهذا العنوان. عيّن كلمة مرور للعودة. يعمل الرابط لمدة 24 ساعة.",
        "حسابك ومساحات عملك وفريقك كما هي.",
      ],
      button: { label: "تعيين كلمة مرور", link: p.link },
    }),
  },
  recovery_not_verified: {
    en: (p) => ({
      subject: "We couldn't verify your Orvistra recovery request",
      paragraphs: [`Hi ${p.name},`, "We reviewed your request and couldn't verify it, so nothing changed.", "If you're a member of an account rather than its owner, ask the owner to invite your new address."],
    }),
    ar: (p) => ({
      subject: "لم نتمكن من التحقق من طلب الاستعادة في أورفيسترا",
      paragraphs: [`مرحبًا ${p.name}،`, "راجعنا طلبك ولم نتمكن من التحقق منه، لذلك لم يتغير شيء.", "إذا كنت عضوًا في حساب ولست مالكه، فاطلب من المالك دعوة عنوانك الجديد."],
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
      subject: "تم إيقاف حسابك في أورفيسترا مؤقتًا",
      paragraphs: [
        `مرحبًا ${p.name}،`,
        `أوقفنا حسابك في أورفيسترا مؤقتًا: ${SUSPENSION_REASON.ar[p.reason]} لا يمكن لأحد العمل فيه أثناء الإيقاف. لا يزال بإمكانك تصدير بياناتك أو حذفها.`,
        ...(p.message ? [`ملاحظة من فريقنا: ${p.message}`] : []),
        "رد على هذه الرسالة وسنساعدك في حل الأمر.",
      ],
    }),
  },
  account_suspension_lifted: {
    en: (p) => ({
      subject: "Your Orvistra account is working again",
      paragraphs: [`Hi ${p.name},`, "We lifted the pause on your Orvistra account. You and your team can work in it again."],
    }),
    ar: (p) => ({
      subject: "عاد حسابك في أورفيسترا للعمل",
      paragraphs: [`مرحبًا ${p.name}،`, "رفعنا الإيقاف عن حسابك في أورفيسترا. يمكنك أنت وفريقك العمل فيه مجددًا."],
    }),
  },
  owner_email_changed: {
    en: (p) => ({
      subject: "The owner of your Orvistra account changed their email",
      paragraphs: [`Hi ${p.name},`, `${p.ownerName} now signs in to your Orvistra account with a different email. Your access and workspaces are unchanged.`],
    }),
    ar: (p) => ({
      subject: "غيّر مالك حسابك في أورفيسترا بريده الإلكتروني",
      paragraphs: [`مرحبًا ${p.name}،`, `يسجّل ${p.ownerName} الدخول الآن إلى حسابكم في أورفيسترا ببريد مختلف. وصولك ومساحات عملك كما هي.`],
    }),
  },
} satisfies Partial<Catalog>;
