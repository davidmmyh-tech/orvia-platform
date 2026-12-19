import { formatMoney } from "@orvistra/content";
import { ADDED, day, PERIOD_NAME, TEST_EN, TEST_AR, END_REASON } from "./shared";
import type { Catalog } from "./types";

const count = (quantity: number, locale: "en" | "ar") => quantity.toLocaleString(locale === "ar" ? "ar-EG" : "en");
/** A renewing line, in words. */
const LINE = {
  en: { workspaces: "Extra workspace", websites: "Website" },
  ar: { workspaces: "مساحة عمل إضافية", websites: "موقع" },
} as const;
/** What a gift is, in words: the amount and the thing. */
const GIFT = {
  en: {
    aiCredits: (n: number) => `${count(n, "en")} AI credit${n === 1 ? "" : "s"}. They never expire, and are used after your monthly credits`,
    storageMb: (n: number) => `${count(n, "en")} MB of extra storage for your files`,
    users: (n: number) => `room for ${count(n, "en")} more ${n === 1 ? "person" : "people"} on your account`,
    workspaces: (n: number) => `${count(n, "en")} more workspace${n === 1 ? "" : "s"}`,
  },
  ar: {
    aiCredits: (n: number) => `${count(n, "ar")} من أرصدة الذكاء الاصطناعي. لا تنتهي صلاحيتها، وتُستخدم بعد رصيدك الشهري`,
    storageMb: (n: number) => `${count(n, "ar")} ميغابايت من مساحة التخزين الإضافية لملفاتك`,
    users: (n: number) => `مكان لعدد ${count(n, "ar")} إضافي من الأشخاص في حسابك`,
    workspaces: (n: number) => `عدد ${count(n, "ar")} إضافي من مساحات العمل`,
  },
} as const;

/** Plans, payments, trials, refunds, add-ons and gifts. */
export const billingEmails = {
  subscription_started: {
    en: (p) => ({
      subject: `You're subscribed to Orvistra ${p.packageName}`,
      paragraphs: [`Hi ${p.name},`, `Your account is on ${p.packageName} for ${PERIOD_NAME.en[p.period]}, paid until ${day(p.endsOn, "en")}. It renews then, unless you cancel.`, `Receipt ${p.receiptNumber}: ${formatMoney(p.amount, p.currency, "en")}.`, ...(p.test ? [TEST_EN] : [])],
      button: { label: "See billing", link: p.link },
    }),
    ar: (p) => ({
      subject: `اشتركت في أورفيسترا ${p.packageName}`,
      paragraphs: [`مرحبًا ${p.name}،`, `حسابك الآن على ${p.packageName} لمدة ${PERIOD_NAME.ar[p.period]}، مدفوعة حتى ${day(p.endsOn, "ar")}. يتجدد حينها ما لم تلغه.`, `الإيصال ${p.receiptNumber}: ${formatMoney(p.amount, p.currency, "ar")}.`, ...(p.test ? [TEST_AR] : [])],
      button: { label: "عرض الفوترة", link: p.link },
    }),
  },
  payment_received: {
    en: (p) => ({
      subject: "Your Orvistra plan renewed",
      paragraphs: [`Hi ${p.name},`, `We renewed ${p.packageName} for ${PERIOD_NAME.en[p.period]}. It's paid until ${day(p.endsOn, "en")}.`, `Receipt ${p.receiptNumber}: ${formatMoney(p.amount, p.currency, "en")}.`, ...(p.test ? [TEST_EN] : [])],
      button: { label: "See the receipt", link: p.link },
    }),
    ar: (p) => ({
      subject: "تجددت خطتك في أورفيسترا",
      paragraphs: [`مرحبًا ${p.name}،`, `جددنا ${p.packageName} لمدة ${PERIOD_NAME.ar[p.period]}. وهي مدفوعة حتى ${day(p.endsOn, "ar")}.`, `الإيصال ${p.receiptNumber}: ${formatMoney(p.amount, p.currency, "ar")}.`, ...(p.test ? [TEST_AR] : [])],
      button: { label: "عرض الإيصال", link: p.link },
    }),
  },
  payment_failed: {
    en: (p) => ({
      subject: "We couldn't renew your Orvistra plan",
      paragraphs: [
        `Hi ${p.name},`,
        p.retryOn
          ? `The renewal payment for ${p.packageName} didn't go through. Your team keeps working, and we'll try again on ${day(p.retryOn, "en")}.`
          : `The renewal payment for ${p.packageName} didn't go through after several tries, so the plan has ended.`,
      ],
      button: { label: "See billing", link: p.link },
    }),
    ar: (p) => ({
      subject: "لم نتمكن من تجديد خطتك في أورفيسترا",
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
      subject: "Your Orvistra plan changes at renewal",
      paragraphs: [`Hi ${p.name},`, `On ${day(p.renewsOn, "en")}, your plan renews as ${p.packageName} for ${PERIOD_NAME.en[p.period]} at ${formatMoney(p.amount, p.currency, "en")}. Its price or limits differ from your current period. You can change or cancel it before then.`],
      button: { label: "See billing", link: p.link },
    }),
    ar: (p) => ({
      subject: "تتغير خطتك في أورفيسترا عند التجديد",
      paragraphs: [`مرحبًا ${p.name}،`, `في ${day(p.renewsOn, "ar")}، تتجدد خطتك على ${p.packageName} لمدة ${PERIOD_NAME.ar[p.period]} بسعر ${formatMoney(p.amount, p.currency, "ar")}. يختلف سعرها أو حدودها عن مدتك الحالية. يمكنك تغييرها أو إلغاؤها قبل ذلك.`],
      button: { label: "عرض الفوترة", link: p.link },
    }),
  },
  subscription_ending: {
    en: (p) => ({
      subject: "Your Orvistra plan ends soon",
      paragraphs: [`Hi ${p.name},`, `${p.packageName} is no longer offered, so your plan ends on ${day(p.endsOn, "en")}. Choose another plan before then to keep your team working.`],
      button: { label: "Choose a plan", link: p.link },
    }),
    ar: (p) => ({
      subject: "تنتهي خطتك في أورفيسترا قريبًا",
      paragraphs: [`مرحبًا ${p.name}،`, `لم تعد ${p.packageName} متاحة، لذلك تنتهي خطتك في ${day(p.endsOn, "ar")}. اختر خطة أخرى قبل ذلك ليواصل فريقك العمل.`],
      button: { label: "اختيار خطة", link: p.link },
    }),
  },
  subscription_canceled: {
    en: (p) => ({
      subject: "Your Orvistra plan has ended",
      paragraphs: [`Hi ${p.name},`, `Your ${p.packageName} plan has ended because ${END_REASON.en[p.reason]}`, "Your data stays. You can subscribe again at any time."],
      button: { label: "See billing", link: p.link },
    }),
    ar: (p) => ({
      subject: "انتهت خطتك في أورفيسترا",
      paragraphs: [`مرحبًا ${p.name}،`, `انتهت خطة ${p.packageName} لأن الاشتراك ${END_REASON.ar[p.reason]}`, "تبقى بياناتك كما هي. يمكنك الاشتراك مجددًا في أي وقت."],
      button: { label: "عرض الفوترة", link: p.link },
    }),
  },
  gift_received: {
    en: (p) => ({
      subject: "A gift from Orvistra for your account",
      paragraphs: [`Hi ${p.name},`, `We've added something to your account, on us: ${GIFT.en[p.feature](p.quantity)}. It's yours to keep, on top of your plan.`, ...(p.message ? [`A note from our team: ${p.message}`] : [])],
      button: { label: "See your plan", link: p.link },
    }),
    ar: (p) => ({
      subject: "هدية من أورفيسترا لحسابك",
      paragraphs: [`مرحبًا ${p.name}،`, `أضفنا إلى حسابك هدية منّا: ${GIFT.ar[p.feature](p.quantity)}. هي لك دائمًا، فوق ما تمنحه خطتك.`, ...(p.message ? [`ملاحظة من فريقنا: ${p.message}`] : [])],
      button: { label: "عرض خطتك", link: p.link },
    }),
  },
  trial_started: {
    en: (p) => ({
      subject: "Your Orvistra trial has started",
      paragraphs: [`Hi ${p.name},`, `Your free trial runs until ${day(p.endsOn, "en")}. Your team is ready: invite the people you work with and set up your workspaces. No card is needed until you choose a plan.`],
      button: { label: "See your plan", link: p.link },
    }),
    ar: (p) => ({
      subject: "بدأت فترتك التجريبية في أورفيسترا",
      paragraphs: [`مرحبًا ${p.name}،`, `تستمر فترتك التجريبية المجانية حتى ${day(p.endsOn, "ar")}. فريقك جاهز: ادعُ من تعمل معهم وجهّز مساحات العمل. لا حاجة إلى بطاقة حتى تختار خطة.`],
      button: { label: "عرض خطتك", link: p.link },
    }),
  },
  trial_ending: {
    en: (p) => ({
      subject: "Your Orvistra trial ends soon",
      paragraphs: [`Hi ${p.name},`, `Your free trial ends on ${day(p.endsOn, "en")}. Choose a plan before then to keep adding people and workspaces. Everything you set up stays.`],
      button: { label: "Choose a plan", link: p.link },
    }),
    ar: (p) => ({
      subject: "تنتهي فترتك التجريبية في أورفيسترا قريبًا",
      paragraphs: [`مرحبًا ${p.name}،`, `تنتهي فترتك التجريبية المجانية في ${day(p.endsOn, "ar")}. اختر خطة قبل ذلك لتواصل إضافة الأشخاص ومساحات العمل. كل ما جهّزته يبقى كما هو.`],
      button: { label: "اختيار خطة", link: p.link },
    }),
  },
  trial_ended: {
    en: (p) => ({
      subject: "Your Orvistra trial has ended",
      paragraphs: [`Hi ${p.name},`, "Your free trial has ended. Your data stays, and you can still sign in, see your work and export it. Choose a plan to add people and workspaces again."],
      button: { label: "Choose a plan", link: p.link },
    }),
    ar: (p) => ({
      subject: "انتهت فترتك التجريبية في أورفيسترا",
      paragraphs: [`مرحبًا ${p.name}،`, "انتهت فترتك التجريبية المجانية. تبقى بياناتك، ويمكنك تسجيل الدخول ورؤية عملك وتصديره. اختر خطة لتضيف الأشخاص ومساحات العمل مجددًا."],
      button: { label: "اختيار خطة", link: p.link },
    }),
  },
  plan_requested: {
    en: (p) => ({
      subject: `${p.requester} asked you to choose an Orvistra plan`,
      paragraphs: [`Hi ${p.name},`, `${p.requester} asked you to choose a plan, so your team can get back to work. Until then, everyone can still sign in and see their work.`],
      button: { label: "Choose a plan", link: p.link },
    }),
    ar: (p) => ({
      subject: `طلب منك ${p.requester} اختيار خطة في أورفيسترا`,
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
      subject: "Added to your Orvistra plan",
      paragraphs: [
        `Hi ${p.name},`,
        p.feature === "aiCredits" ? `Your team has ${ADDED.en(p)}. They never expire and are used after the monthly ones.` : `Your team has ${ADDED.en(p)}, on top of your plan, for good.`,
        `Receipt ${p.receiptNumber}: ${formatMoney(p.amount, p.currency, "en")}.`,
        ...(p.test ? [TEST_EN] : []),
      ],
      button: { label: "See the receipt", link: p.link },
    }),
    ar: (p) => ({
      subject: "أُضيف إلى خطتك في أورفيسترا",
      paragraphs: [
        `مرحبًا ${p.name}،`,
        p.feature === "aiCredits" ? `أصبح لدى فريقك ${ADDED.ar(p)}. لا ينتهي ويُستخدم بعد الرصيد الشهري.` : `أصبح لدى فريقك ${ADDED.ar(p)} فوق خطتك، بشكل دائم.`,
        `الإيصال ${p.receiptNumber}: ${formatMoney(p.amount, p.currency, "ar")}.`,
        ...(p.test ? [TEST_AR] : []),
      ],
      button: { label: "عرض الإيصال", link: p.link },
    }),
  },
  renewal_lines: {
    en: (p) => ({
      subject: "Your Orvistra renewal, line by line",
      paragraphs: [
        `Hi ${p.name},`,
        `On ${day(p.renewsOn, "en")}, your plan renews for ${PERIOD_NAME.en[p.period]} in one payment of ${formatMoney(p.total, p.currency, "en")}:`,
        `${p.packageName}: ${formatMoney(p.planAmount, p.currency, "en")}`,
        ...p.lines.map((line) => `${LINE.en[line.feature]}${line.workspaceName ? ` (${line.workspaceName})` : " (not in use yet)"}: ${formatMoney(line.amount, p.currency, "en")}`),
        ...(p.locking > 0 ? [`${count(p.locking, "en")} ${p.locking === 1 ? "workspace is" : "workspaces are"} not in this renewal and will be locked then. Nothing is deleted, and you can unlock later.`] : []),
        "You can choose what renews under Billing before then.",
      ],
      button: { label: "See billing", link: p.link },
    }),
    ar: (p) => ({
      subject: "تجديد خطتك في أورفيسترا، بندًا بندًا",
      paragraphs: [
        `مرحبًا ${p.name}،`,
        `في ${day(p.renewsOn, "ar")}، تتجدد خطتك لمدة ${PERIOD_NAME.ar[p.period]} بدفعة واحدة قدرها ${formatMoney(p.total, p.currency, "ar")}:`,
        `${p.packageName}: ${formatMoney(p.planAmount, p.currency, "ar")}`,
        ...p.lines.map((line) => `${LINE.ar[line.feature]}${line.workspaceName ? ` (${line.workspaceName})` : " (غير مستخدمة بعد)"}: ${formatMoney(line.amount, p.currency, "ar")}`),
        ...(p.locking > 0 ? [`مساحات عمل خارج هذا التجديد وستُقفل حينها: ${count(p.locking, "ar")}. لا يُحذف شيء، ويمكنك فتحها لاحقًا.`] : []),
        "يمكنك اختيار ما يتجدد من صفحة الفوترة قبل ذلك.",
      ],
      button: { label: "عرض الفوترة", link: p.link },
    }),
  },
  line_bought: {
    en: (p) => ({
      subject: "Added to your Orvistra plan",
      paragraphs: [
        `Hi ${p.name},`,
        p.feature === "workspaces" ? "Your plan now has room for one more workspace." : "Your plan now covers one more workspace's website.",
        `You paid for the ${count(p.days, "en")} ${p.days === 1 ? "day" : "days"} left until ${day(p.endsOn, "en")}. From then it renews with your plan, unless you stop it under Billing.`,
        `Receipt ${p.receiptNumber}: ${formatMoney(p.amount, p.currency, "en")}.`,
        ...(p.test ? [TEST_EN] : []),
      ],
      button: { label: "See the receipt", link: p.link },
    }),
    ar: (p) => ({
      subject: "أُضيف إلى خطتك في أورفيسترا",
      paragraphs: [
        `مرحبًا ${p.name}،`,
        p.feature === "workspaces" ? "أصبحت خطتك تتسع لمساحة عمل إضافية." : "أصبحت خطتك تشمل موقع مساحة عمل إضافية.",
        `دفعت عن الأيام المتبقية (${count(p.days, "ar")}) حتى ${day(p.endsOn, "ar")}. بعدها تتجدد مع خطتك، ما لم توقفها من صفحة الفوترة.`,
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
} satisfies Partial<Catalog>;
