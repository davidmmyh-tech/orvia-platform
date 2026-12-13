import { formatMoney } from "@orvia/content";
import type { AccountSuspensionReason, BillingPeriod, Currency, LimitFeature, Locale, SubscriptionEndReason } from "../../../../generated/prisma/enums";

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
  /** Lost owner recovery (admin-views-bounces-and-recovery.md). To the new address: confirm it. */
  recovery_confirm: { name: string; link: string };
  /** To the owner's current address, when a request is linked to their account. */
  recovery_requested: { name: string; link: string };
  /** To the new address: approved, set a password (link: 24 hours). */
  recovery_approved: { name: string; link: string };
  /** To the new address: rejected. Never the reason. */
  recovery_not_verified: { name: string };
  /** To the account's other members: the owner now signs in with another address. */
  owner_email_changed: { name: string; ownerName: string };
  /** To the owner, when staff suspend the account (by hand). `message`: staff's words, as written. */
  account_suspended: { name: string; reason: AccountSuspensionReason; message: string | null };
  account_suspension_lifted: { name: string };
  /**
   * Billing (subscriptions-and-payments.md, Emails). To the owner. `packageName` in the reader's
   * language; amounts in the smallest unit; dates ISO. `test`: simulated money, labelled as such.
   */
  subscription_started: { name: string; packageName: string; period: BillingPeriod; amount: number; currency: Currency; receiptNumber: string; endsOn: string; test: boolean; link: string };
  payment_received: { name: string; packageName: string; period: BillingPeriod; amount: number; currency: Currency; receiptNumber: string; endsOn: string; test: boolean; link: string };
  /** `retryOn`: the next try, or null after the last one (the subscription then ends). */
  payment_failed: { name: string; packageName: string; retryOn: string | null; link: string };
  renewal_changing: { name: string; packageName: string; period: BillingPeriod; renewsOn: string; amount: number; currency: Currency; link: string };
  subscription_ending: { name: string; packageName: string; endsOn: string; link: string };
  // Trial (docs/features/billing/trial-and-limits.md)
  trial_started: { name: string; endsOn: string; link: string };
  trial_ending: { name: string; endsOn: string; link: string };
  trial_ended: { name: string; link: string };
  // Someone asked the owner to choose a plan (trial-and-limits.md). `requester`: their name.
  plan_requested: { name: string; requester: string; link: string };
  subscription_canceled: { name: string; packageName: string; reason: SubscriptionEndReason; link: string };
  refund_requested: { name: string; receiptNumber: string };
  refund_refunded: { name: string; receiptNumber: string; amount: number; currency: Currency; test: boolean };
  refund_refused: { name: string; receiptNumber: string };
  // Add-ons (docs/features/billing/add-ons-and-credits.md). `credits`: a pack's credits in all.
  add_on_bought: { name: string; feature: LimitFeature; quantity: number; credits: number | null; amount: number; currency: Currency; receiptNumber: string; test: boolean; link: string };
};

const count = (value: number, locale: Locale) => new Intl.NumberFormat(locale).format(value);

/** What an add-on gave the team, in the reader's language. */
const ADDED: Record<Locale, (p: EmailParams["add_on_bought"]) => string> = {
  en: (p) =>
    p.feature === "users"
      ? `${count(p.quantity, "en")} more ${p.quantity === 1 ? "person" : "people"}`
      : p.feature === "workspaces"
        ? `${count(p.quantity, "en")} more ${p.quantity === 1 ? "workspace" : "workspaces"}`
        : `${count(p.credits ?? 0, "en")} more AI credits`,
  ar: (p) => (p.feature === "users" ? `${count(p.quantity, "ar")} أشخاص إضافيون` : p.feature === "workspaces" ? `${count(p.quantity, "ar")} مساحات عمل إضافية` : `${count(p.credits ?? 0, "ar")} رصيد ذكاء اصطناعي إضافي`),
};

const day = (iso: string, locale: Locale) => new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "UTC" }).format(new Date(iso));

export type EmailTemplate = keyof EmailParams;

/** One email to send: which template, to whom, in which language, with its values. */
export type EmailMessage = { [K in EmailTemplate]: { template: K; to: string; locale: Locale; params: EmailParams[K] } }[EmailTemplate];

type Copy = { subject: string; paragraphs: string[]; button?: { label: string; link: string } };
type Catalog = { [K in EmailTemplate]: Record<Locale, (p: EmailParams[K]) => Copy> };

/** Why staff paused an account, in the reader's language. */
const SUSPENSION_REASON: Record<Locale, Record<AccountSuspensionReason, string>> = {
  en: {
    payment_issue: "there's a problem with a payment.",
    terms_violation: "it was used in a way our terms don't allow.",
    security_review: "we're checking its security.",
    other: "our team needs to talk with you.",
  },
  ar: {
    payment_issue: "هناك مشكلة في دفعة.",
    terms_violation: "استُخدم بطريقة لا تسمح بها شروطنا.",
    security_review: "نراجع أمانه.",
    other: "يحتاج فريقنا إلى التحدث معك.",
  },
};

const PERIOD_NAME: Record<Locale, Record<BillingPeriod, string>> = {
  en: { month_1: "1 month", month_3: "3 months", month_6: "6 months", month_12: "12 months" },
  ar: { month_1: "شهر واحد", month_3: "3 أشهر", month_6: "6 أشهر", month_12: "12 شهرًا" },
};
const TEST_EN = "TEST: no money was taken. Orvia isn't taking real payments yet.";
const TEST_AR = "تجربة: لم يُخصم أي مبلغ. لا تستقبل أورفيا مدفوعات حقيقية بعد.";

/** Why a subscription ended, in the reader's language. */
const END_REASON: Record<Locale, Record<SubscriptionEndReason, string>> = {
  en: {
    payment_failed: "its first payment didn't go through.",
    canceled_by_owner: "it was set to end with its paid period.",
    renewal_failed: "we couldn't take the renewal payment after several tries.",
    package_ended: "its package is no longer offered.",
    refunded: "a payment for it was refunded.",
    chargeback: "a payment for it was reversed by the card's bank.",
    account_deleted: "the account is being deleted.",
  },
  ar: {
    payment_failed: "لم تتم دفعته الأولى.",
    canceled_by_owner: "ضُبط لينتهي مع نهاية مدته المدفوعة.",
    renewal_failed: "لم نتمكن من تحصيل دفعة التجديد بعد عدة محاولات.",
    package_ended: "لم تعد باقته متاحة.",
    refunded: "استُرد مبلغ دفعة له.",
    chargeback: "ألغى بنك البطاقة دفعة له.",
    account_deleted: "الحساب قيد الحذف.",
  },
};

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
  recovery_confirm: {
    en: (p) => ({
      subject: "Confirm this address for your Orvia recovery request",
      paragraphs: [
        `Hi ${p.name},`,
        "Confirm this is your address so our team can review your request. The link works for 24 hours.",
        "Once confirmed, we review your answers by hand. You'll hear from us at this address.",
        IGNORE_EN,
      ],
      button: { label: "Confirm this address", link: p.link },
    }),
    ar: (p) => ({
      subject: "أكّد هذا العنوان لطلب الاستعادة في أورفيا",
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
      subject: "Someone asked to recover your Orvia account",
      paragraphs: [
        `Hi ${p.name},`,
        "Someone asked our team to move your Orvia sign-in to a new email address. Nothing changes for at least 24 hours, and only after our team approves it.",
        "If this was you, there's nothing to do. If it wasn't, sign in and choose This wasn't me, or reply to this email.",
      ],
      button: { label: "Sign in", link: p.link },
    }),
    ar: (p) => ({
      subject: "طلب أحدهم استعادة حسابك في أورفيا",
      paragraphs: [
        `مرحبًا ${p.name}،`,
        "طلب أحدهم من فريقنا نقل تسجيل دخولك في أورفيا إلى بريد إلكتروني جديد. لن يتغير شيء قبل 24 ساعة على الأقل، ولا يتغير إلا بعد موافقة فريقنا.",
        "إذا كنت أنت، فلا شيء عليك. وإن لم تكن أنت، سجّل الدخول واختر «لست أنا»، أو رد على هذه الرسالة.",
      ],
      button: { label: "تسجيل الدخول", link: p.link },
    }),
  },
  recovery_approved: {
    en: (p) => ({
      subject: "Your Orvia account is yours again",
      paragraphs: [
        `Hi ${p.name},`,
        "We approved your request. Your Orvia account now signs in with this address. Set a password to get back in. The link works for 24 hours.",
        "Your account, workspaces and team are as they were.",
      ],
      button: { label: "Set a password", link: p.link },
    }),
    ar: (p) => ({
      subject: "عاد حسابك في أورفيا إليك",
      paragraphs: [
        `مرحبًا ${p.name}،`,
        "وافقنا على طلبك. يسجّل حسابك في أورفيا الدخول الآن بهذا العنوان. عيّن كلمة مرور للعودة. يعمل الرابط لمدة 24 ساعة.",
        "حسابك ومساحات عملك وفريقك كما هي.",
      ],
      button: { label: "تعيين كلمة مرور", link: p.link },
    }),
  },
  recovery_not_verified: {
    en: (p) => ({
      subject: "We couldn't verify your Orvia recovery request",
      paragraphs: [`Hi ${p.name},`, "We reviewed your request and couldn't verify it, so nothing changed.", "If you're a member of an account rather than its owner, ask the owner to invite your new address."],
    }),
    ar: (p) => ({
      subject: "لم نتمكن من التحقق من طلب الاستعادة في أورفيا",
      paragraphs: [`مرحبًا ${p.name}،`, "راجعنا طلبك ولم نتمكن من التحقق منه، لذلك لم يتغير شيء.", "إذا كنت عضوًا في حساب ولست مالكه، فاطلب من المالك دعوة عنوانك الجديد."],
    }),
  },
  account_suspended: {
    en: (p) => ({
      subject: "Your Orvia account is paused",
      paragraphs: [
        `Hi ${p.name},`,
        `We paused your Orvia account: ${SUSPENSION_REASON.en[p.reason]} While it's paused, nobody can work in it. You can still export or delete your data.`,
        ...(p.message ? [`A note from our team: ${p.message}`] : []),
        "Reply to this email and we'll help you sort it out.",
      ],
    }),
    ar: (p) => ({
      subject: "تم إيقاف حسابك في أورفيا مؤقتًا",
      paragraphs: [
        `مرحبًا ${p.name}،`,
        `أوقفنا حسابك في أورفيا مؤقتًا: ${SUSPENSION_REASON.ar[p.reason]} لا يمكن لأحد العمل فيه أثناء الإيقاف. لا يزال بإمكانك تصدير بياناتك أو حذفها.`,
        ...(p.message ? [`ملاحظة من فريقنا: ${p.message}`] : []),
        "رد على هذه الرسالة وسنساعدك في حل الأمر.",
      ],
    }),
  },
  account_suspension_lifted: {
    en: (p) => ({
      subject: "Your Orvia account is working again",
      paragraphs: [`Hi ${p.name},`, "We lifted the pause on your Orvia account. You and your team can work in it again."],
    }),
    ar: (p) => ({
      subject: "عاد حسابك في أورفيا للعمل",
      paragraphs: [`مرحبًا ${p.name}،`, "رفعنا الإيقاف عن حسابك في أورفيا. يمكنك أنت وفريقك العمل فيه مجددًا."],
    }),
  },
  owner_email_changed: {
    en: (p) => ({
      subject: "The owner of your Orvia account changed their email",
      paragraphs: [`Hi ${p.name},`, `${p.ownerName} now signs in to your Orvia account with a different email. Your access and workspaces are unchanged.`],
    }),
    ar: (p) => ({
      subject: "غيّر مالك حسابك في أورفيا بريده الإلكتروني",
      paragraphs: [`مرحبًا ${p.name}،`, `يسجّل ${p.ownerName} الدخول الآن إلى حسابكم في أورفيا ببريد مختلف. وصولك ومساحات عملك كما هي.`],
    }),
  },
  subscription_started: {
    en: (p) => ({
      subject: `You're subscribed to Orvia ${p.packageName}`,
      paragraphs: [`Hi ${p.name},`, `Your account is on ${p.packageName} for ${PERIOD_NAME.en[p.period]}, paid until ${day(p.endsOn, "en")}. It renews then, unless you cancel.`, `Receipt ${p.receiptNumber}: ${formatMoney(p.amount, p.currency, "en")}.`, ...(p.test ? [TEST_EN] : [])],
      button: { label: "See billing", link: p.link },
    }),
    ar: (p) => ({
      subject: `اشتركت في أورفيا ${p.packageName}`,
      paragraphs: [`مرحبًا ${p.name}،`, `حسابك الآن على ${p.packageName} لمدة ${PERIOD_NAME.ar[p.period]}، مدفوعة حتى ${day(p.endsOn, "ar")}. يتجدد حينها ما لم تلغه.`, `الإيصال ${p.receiptNumber}: ${formatMoney(p.amount, p.currency, "ar")}.`, ...(p.test ? [TEST_AR] : [])],
      button: { label: "عرض الفوترة", link: p.link },
    }),
  },
  payment_received: {
    en: (p) => ({
      subject: "Your Orvia plan renewed",
      paragraphs: [`Hi ${p.name},`, `We renewed ${p.packageName} for ${PERIOD_NAME.en[p.period]}. It's paid until ${day(p.endsOn, "en")}.`, `Receipt ${p.receiptNumber}: ${formatMoney(p.amount, p.currency, "en")}.`, ...(p.test ? [TEST_EN] : [])],
      button: { label: "See the receipt", link: p.link },
    }),
    ar: (p) => ({
      subject: "تجددت خطتك في أورفيا",
      paragraphs: [`مرحبًا ${p.name}،`, `جددنا ${p.packageName} لمدة ${PERIOD_NAME.ar[p.period]}. وهي مدفوعة حتى ${day(p.endsOn, "ar")}.`, `الإيصال ${p.receiptNumber}: ${formatMoney(p.amount, p.currency, "ar")}.`, ...(p.test ? [TEST_AR] : [])],
      button: { label: "عرض الإيصال", link: p.link },
    }),
  },
  payment_failed: {
    en: (p) => ({
      subject: "We couldn't renew your Orvia plan",
      paragraphs: [
        `Hi ${p.name},`,
        p.retryOn
          ? `The renewal payment for ${p.packageName} didn't go through. Your team keeps working, and we'll try again on ${day(p.retryOn, "en")}.`
          : `The renewal payment for ${p.packageName} didn't go through after several tries, so the plan has ended.`,
      ],
      button: { label: "See billing", link: p.link },
    }),
    ar: (p) => ({
      subject: "لم نتمكن من تجديد خطتك في أورفيا",
      paragraphs: [
        `مرحبًا ${p.name}،`,
        p.retryOn
          ? `لم تتم دفعة تجديد ${p.packageName}. يواصل فريقك العمل، وسنحاول مرة أخرى في ${day(p.retryOn, "ar")}.`
          : `لم تتم دفعة تجديد ${p.packageName} بعد عدة محاولات، لذلك انتهت الخطة.`,
      ],
      button: { label: "عرض الفوترة", link: p.link },
    }),
  },
  renewal_changing: {
    en: (p) => ({
      subject: "Your Orvia plan changes at renewal",
      paragraphs: [`Hi ${p.name},`, `On ${day(p.renewsOn, "en")}, your plan renews as ${p.packageName} for ${PERIOD_NAME.en[p.period]} at ${formatMoney(p.amount, p.currency, "en")}. Its price or limits differ from your current period. You can change or cancel it before then.`],
      button: { label: "See billing", link: p.link },
    }),
    ar: (p) => ({
      subject: "تتغير خطتك في أورفيا عند التجديد",
      paragraphs: [`مرحبًا ${p.name}،`, `في ${day(p.renewsOn, "ar")}، تتجدد خطتك على ${p.packageName} لمدة ${PERIOD_NAME.ar[p.period]} بسعر ${formatMoney(p.amount, p.currency, "ar")}. يختلف سعرها أو حدودها عن مدتك الحالية. يمكنك تغييرها أو إلغاؤها قبل ذلك.`],
      button: { label: "عرض الفوترة", link: p.link },
    }),
  },
  subscription_ending: {
    en: (p) => ({
      subject: "Your Orvia plan ends soon",
      paragraphs: [`Hi ${p.name},`, `${p.packageName} is no longer offered, so your plan ends on ${day(p.endsOn, "en")}. Choose another plan before then to keep your team working.`],
      button: { label: "Choose a plan", link: p.link },
    }),
    ar: (p) => ({
      subject: "تنتهي خطتك في أورفيا قريبًا",
      paragraphs: [`مرحبًا ${p.name}،`, `لم تعد ${p.packageName} متاحة، لذلك تنتهي خطتك في ${day(p.endsOn, "ar")}. اختر خطة أخرى قبل ذلك ليواصل فريقك العمل.`],
      button: { label: "اختيار خطة", link: p.link },
    }),
  },
  subscription_canceled: {
    en: (p) => ({
      subject: "Your Orvia plan has ended",
      paragraphs: [`Hi ${p.name},`, `Your ${p.packageName} plan has ended because ${END_REASON.en[p.reason]}`, "Your data stays. You can subscribe again at any time."],
      button: { label: "See billing", link: p.link },
    }),
    ar: (p) => ({
      subject: "انتهت خطتك في أورفيا",
      paragraphs: [`مرحبًا ${p.name}،`, `انتهت خطة ${p.packageName} لأن الاشتراك ${END_REASON.ar[p.reason]}`, "تبقى بياناتك كما هي. يمكنك الاشتراك مجددًا في أي وقت."],
      button: { label: "عرض الفوترة", link: p.link },
    }),
  },
  trial_started: {
    en: (p) => ({
      subject: "Your Orvia trial has started",
      paragraphs: [`Hi ${p.name},`, `Your free trial runs until ${day(p.endsOn, "en")}. Your team is ready: invite the people you work with and set up your workspaces. No card is needed until you choose a plan.`],
      button: { label: "See your plan", link: p.link },
    }),
    ar: (p) => ({
      subject: "بدأت فترتك التجريبية في أورفيا",
      paragraphs: [`مرحبًا ${p.name}،`, `تستمر فترتك التجريبية المجانية حتى ${day(p.endsOn, "ar")}. فريقك جاهز: ادعُ من تعمل معهم وجهّز مساحات العمل. لا حاجة إلى بطاقة حتى تختار خطة.`],
      button: { label: "عرض خطتك", link: p.link },
    }),
  },
  trial_ending: {
    en: (p) => ({
      subject: "Your Orvia trial ends soon",
      paragraphs: [`Hi ${p.name},`, `Your free trial ends on ${day(p.endsOn, "en")}. Choose a plan before then to keep adding people and workspaces. Everything you set up stays.`],
      button: { label: "Choose a plan", link: p.link },
    }),
    ar: (p) => ({
      subject: "تنتهي فترتك التجريبية في أورفيا قريبًا",
      paragraphs: [`مرحبًا ${p.name}،`, `تنتهي فترتك التجريبية المجانية في ${day(p.endsOn, "ar")}. اختر خطة قبل ذلك لتواصل إضافة الأشخاص ومساحات العمل. كل ما جهّزته يبقى كما هو.`],
      button: { label: "اختيار خطة", link: p.link },
    }),
  },
  trial_ended: {
    en: (p) => ({
      subject: "Your Orvia trial has ended",
      paragraphs: [`Hi ${p.name},`, "Your free trial has ended. Your data stays, and you can still sign in, see your work and export it. Choose a plan to add people and workspaces again."],
      button: { label: "Choose a plan", link: p.link },
    }),
    ar: (p) => ({
      subject: "انتهت فترتك التجريبية في أورفيا",
      paragraphs: [`مرحبًا ${p.name}،`, "انتهت فترتك التجريبية المجانية. تبقى بياناتك، ويمكنك تسجيل الدخول ورؤية عملك وتصديره. اختر خطة لتضيف الأشخاص ومساحات العمل مجددًا."],
      button: { label: "اختيار خطة", link: p.link },
    }),
  },
  plan_requested: {
    en: (p) => ({
      subject: `${p.requester} asked you to choose an Orvia plan`,
      paragraphs: [`Hi ${p.name},`, `${p.requester} asked you to choose a plan, so your team can get back to work. Until then, everyone can still sign in and see their work.`],
      button: { label: "Choose a plan", link: p.link },
    }),
    ar: (p) => ({
      subject: `طلب منك ${p.requester} اختيار خطة في أورفيا`,
      paragraphs: [`مرحبًا ${p.name}،`, `طلب منك ${p.requester} اختيار خطة ليعود فريقك إلى العمل. حتى ذلك الحين، يمكن للجميع تسجيل الدخول ورؤية عملهم.`],
      button: { label: "اختيار خطة", link: p.link },
    }),
  },
  refund_requested: {
    en: (p) => ({ subject: "We received your refund request", paragraphs: [`Hi ${p.name},`, `We received your request for a refund of receipt ${p.receiptNumber}. Our team will look at it and email you the decision.`] }),
    ar: (p) => ({ subject: "استلمنا طلب الاسترداد", paragraphs: [`مرحبًا ${p.name}،`, `استلمنا طلبك لاسترداد مبلغ الإيصال ${p.receiptNumber}. سيراجعه فريقنا ويراسلك بالقرار.`] }),
  },
  refund_refunded: {
    en: (p) => ({
      subject: "Your refund is on its way",
      paragraphs: [`Hi ${p.name},`, `We refunded ${formatMoney(p.amount, p.currency, "en")} of receipt ${p.receiptNumber} to the card you paid with. Banks can take a few days to show it. The plan it paid for has ended.`, ...(p.test ? [TEST_EN] : [])],
    }),
    ar: (p) => ({
      subject: "استرداد مبلغك في الطريق",
      paragraphs: [`مرحبًا ${p.name}،`, `رددنا ${formatMoney(p.amount, p.currency, "ar")} من الإيصال ${p.receiptNumber} إلى البطاقة التي دفعت بها. قد تستغرق البنوك بضعة أيام لإظهاره. وانتهت الخطة التي دُفع لها.`, ...(p.test ? [TEST_AR] : [])],
    }),
  },
  add_on_bought: {
    en: (p) => ({
      subject: "Added to your Orvia plan",
      paragraphs: [
        `Hi ${p.name},`,
        p.feature === "aiCredits" ? `Your team has ${ADDED.en(p)}. They never expire and are used after the monthly ones.` : `Your team has ${ADDED.en(p)}, on top of your plan, for good.`,
        `Receipt ${p.receiptNumber}: ${formatMoney(p.amount, p.currency, "en")}.`,
        ...(p.test ? [TEST_EN] : []),
      ],
      button: { label: "See the receipt", link: p.link },
    }),
    ar: (p) => ({
      subject: "أُضيف إلى خطتك في أورفيا",
      paragraphs: [
        `مرحبًا ${p.name}،`,
        p.feature === "aiCredits" ? `أصبح لدى فريقك ${ADDED.ar(p)}. لا ينتهي ويُستخدم بعد الرصيد الشهري.` : `أصبح لدى فريقك ${ADDED.ar(p)} فوق خطتك، بشكل دائم.`,
        `الإيصال ${p.receiptNumber}: ${formatMoney(p.amount, p.currency, "ar")}.`,
        ...(p.test ? [TEST_AR] : []),
      ],
      button: { label: "عرض الإيصال", link: p.link },
    }),
  },
  refund_refused: {
    en: (p) => ({ subject: "About your refund request", paragraphs: [`Hi ${p.name},`, `We looked at your request for a refund of receipt ${p.receiptNumber} and can't refund it. Reply to this email if you'd like to talk it through.`] }),
    ar: (p) => ({ subject: "بخصوص طلب الاسترداد", paragraphs: [`مرحبًا ${p.name}،`, `راجعنا طلبك لاسترداد مبلغ الإيصال ${p.receiptNumber} ولا يمكننا رده. رد على هذه الرسالة إن أردت مناقشته.`] }),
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
