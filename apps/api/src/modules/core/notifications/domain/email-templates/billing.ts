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
    aiCredits: (n: number) => `${count(n, "ar")} من أرصدة الذكاء الاصطناعي. مش بتنتهي، وبتتستخدم بعد رصيدك الشهري`,
    storageMb: (n: number) => `${count(n, "ar")} ميجابايت زيادة في مساحة التخزين لملفاتك`,
    users: (n: number) => `مكان لعدد ${count(n, "ar")} زيادة من الأشخاص في حسابك`,
    workspaces: (n: number) => `عدد ${count(n, "ar")} زيادة من مساحات العمل`,
  },
} as const;

/** Plans, payments, trials, refunds, add-ons and gifts. */
export const billingEmails = {
  subscription_started: {
    en: (p) => ({
      subject: `You're subscribed to Orvistra ${p.packageName}`,
      paragraphs: [`Hi ${p.name},`, `Your account is on ${p.packageName} for ${PERIOD_NAME.en[p.period]}, paid until ${day(p.endsOn, "en")}. Pay the next period before then to keep it; we'll remind you.`, `Receipt ${p.receiptNumber}: ${formatMoney(p.amount, p.currency, "en")}.`, ...(p.test ? [TEST_EN] : [])],
      button: { label: "See billing", link: p.link },
    }),
    ar: (p) => ({
      subject: `اشتركت في أورفيسترا ${p.packageName}`,
      paragraphs: [`أهلًا ${p.name}،`, `حسابك دلوقتي على ${p.packageName} لمدة ${PERIOD_NAME.ar[p.period]}، ومدفوع لحد ${day(p.endsOn, "ar")}. ادفع المدة الجاية قبل كده عشان تفضل معاك، وهنفكّرك.`, `الإيصال ${p.receiptNumber}: ${formatMoney(p.amount, p.currency, "ar")}.`, ...(p.test ? [TEST_AR] : [])],
      button: { label: "شوف الفواتير", link: p.link },
    }),
  },
  payment_received: {
    en: (p) => ({
      subject: "Your next Orvistra period is paid",
      paragraphs: [`Hi ${p.name},`, `Thank you. Your next ${PERIOD_NAME.en[p.period]} of ${p.packageName} is paid: it starts on ${day(p.startsOn, "en")} and runs until ${day(p.endsOn, "en")}.`, `Receipt ${p.receiptNumber}: ${formatMoney(p.amount, p.currency, "en")}.`, ...(p.test ? [TEST_EN] : [])],
      button: { label: "See the receipt", link: p.link },
    }),
    ar: (p) => ({
      subject: "المدة الجاية في أورفيسترا اتدفعت",
      paragraphs: [`أهلًا ${p.name}،`, `شكرًا ليك. المدة الجاية من ${p.packageName} (${PERIOD_NAME.ar[p.period]}) اتدفعت: هتبدأ يوم ${day(p.startsOn, "ar")} وتفضل لحد ${day(p.endsOn, "ar")}.`, `الإيصال ${p.receiptNumber}: ${formatMoney(p.amount, p.currency, "ar")}.`, ...(p.test ? [TEST_AR] : [])],
      button: { label: "شوف الإيصال", link: p.link },
    }),
  },
  subscription_ending: {
    en: (p) => ({
      subject: "Your Orvistra plan ends soon",
      paragraphs: [`Hi ${p.name},`, `${p.packageName} is no longer offered, so your plan ends on ${day(p.endsOn, "en")}. Choose another plan before then to keep your team working.`],
      button: { label: "Choose a plan", link: p.link },
    }),
    ar: (p) => ({
      subject: "باقتك في أورفيسترا هتنتهي قريب",
      paragraphs: [`أهلًا ${p.name}،`, `${p.packageName} ما بقتش متاحة، فباقتك هتنتهي يوم ${day(p.endsOn, "ar")}. اختار باقة تانية قبل كده عشان فريقك يفضل شغال.`],
      button: { label: "اختار باقة", link: p.link },
    }),
  },
  subscription_canceled: {
    en: (p) => ({
      subject: "Your Orvistra plan has ended",
      paragraphs: [`Hi ${p.name},`, `Your ${p.packageName} plan has ended because ${END_REASON.en[p.reason]}`, "Your data stays. You can subscribe again at any time."],
      button: { label: "See billing", link: p.link },
    }),
    ar: (p) => ({
      subject: "باقتك في أورفيسترا انتهت",
      paragraphs: [`أهلًا ${p.name}،`, `باقة ${p.packageName} انتهت عشان ${END_REASON.ar[p.reason]}`, "بياناتك زي ما هي. تقدر تشترك تاني في أي وقت."],
      button: { label: "شوف الفواتير", link: p.link },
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
      paragraphs: [`أهلًا ${p.name}،`, `ضفنا لحسابك هدية مننا: ${GIFT.ar[p.feature](p.quantity)}. دي بتاعتك على طول، فوق اللي في باقتك.`, ...(p.message ? [`ملاحظة من فريقنا: ${p.message}`] : [])],
      button: { label: "شوف باقتك", link: p.link },
    }),
  },
  trial_started: {
    en: (p) => ({
      subject: "Your Orvistra trial has started",
      paragraphs: [`Hi ${p.name},`, `Your free trial runs until ${day(p.endsOn, "en")}. Your team is ready: invite the people you work with and set up your workspaces. No card is needed until you choose a plan.`],
      button: { label: "See your plan", link: p.link },
    }),
    ar: (p) => ({
      subject: "الفترة التجريبية بتاعتك في أورفيسترا بدأت",
      paragraphs: [`أهلًا ${p.name}،`, `الفترة التجريبية المجانية شغالة لحد ${day(p.endsOn, "ar")}. فريقك جاهز: ادعي الناس اللي بتشتغل معاهم وجهّز مساحات عملك. مش محتاج بطاقة لحد ما تختار باقة.`],
      button: { label: "شوف باقتك", link: p.link },
    }),
  },
  trial_ending: {
    en: (p) => ({
      subject: "Your Orvistra trial ends soon",
      paragraphs: [`Hi ${p.name},`, `Your free trial ends on ${day(p.endsOn, "en")}. Choose a plan before then to keep adding people and workspaces. Everything you set up stays.`],
      button: { label: "Choose a plan", link: p.link },
    }),
    ar: (p) => ({
      subject: "الفترة التجريبية بتاعتك في أورفيسترا هتنتهي قريب",
      paragraphs: [`أهلًا ${p.name}،`, `الفترة التجريبية المجانية هتنتهي يوم ${day(p.endsOn, "ar")}. اختار باقة قبل كده عشان تفضل تضيف ناس ومساحات عمل. كل اللي جهّزته هيفضل زي ما هو.`],
      button: { label: "اختار باقة", link: p.link },
    }),
  },
  trial_ended: {
    en: (p) => ({
      subject: "Your Orvistra trial has ended",
      paragraphs: [`Hi ${p.name},`, "Your free trial has ended. Your data stays, and you can still sign in, see your work and export it. Choose a plan to add people and workspaces again."],
      button: { label: "Choose a plan", link: p.link },
    }),
    ar: (p) => ({
      subject: "الفترة التجريبية بتاعتك في أورفيسترا انتهت",
      paragraphs: [`أهلًا ${p.name}،`, "الفترة التجريبية المجانية انتهت. بياناتك زي ما هي، ولسه تقدر تسجّل الدخول وتشوف شغلك وتصدّره. اختار باقة عشان تضيف ناس ومساحات عمل تاني."],
      button: { label: "اختار باقة", link: p.link },
    }),
  },
  plan_requested: {
    en: (p) => ({
      subject: `${p.requester} asked you to choose an Orvistra plan`,
      paragraphs: [`Hi ${p.name},`, `${p.requester} asked you to choose a plan, so your team can get back to work. Until then, everyone can still sign in and see their work.`],
      button: { label: "Choose a plan", link: p.link },
    }),
    ar: (p) => ({
      subject: `${p.requester} طلب منك تختار باقة في أورفيسترا`,
      paragraphs: [`أهلًا ${p.name}،`, `${p.requester} طلب منك تختار باقة عشان فريقك يرجع يشتغل. لحد ما ده يحصل، الكل يقدر يسجّل الدخول ويشوف شغله.`],
      button: { label: "اختار باقة", link: p.link },
    }),
  },
  refund_requested: {
    en: (p) => ({ subject: "We received your refund request", paragraphs: [`Hi ${p.name},`, `We received your request for a refund of receipt ${p.receiptNumber}. Our team will look at it and email you the decision.`] }),
    ar: (p) => ({ subject: "طلب الاسترداد بتاعك وصلنا", paragraphs: [`أهلًا ${p.name}،`, `وصلنا طلبك لاسترداد فلوس الإيصال ${p.receiptNumber}. فريقنا هيراجعه ويبعت لك القرار.`] }),
  },
  refund_refunded: {
    en: (p) => ({
      subject: "Your refund is on its way",
      paragraphs: [`Hi ${p.name},`, `We refunded ${formatMoney(p.amount, p.currency, "en")} of receipt ${p.receiptNumber} to the card you paid with. Banks can take a few days to show it. The plan it paid for has ended.`, ...(p.test ? [TEST_EN] : [])],
    }),
    ar: (p) => ({
      subject: "فلوسك راجعة لك في الطريق",
      paragraphs: [`أهلًا ${p.name}،`, `رجّعنا ${formatMoney(p.amount, p.currency, "ar")} من الإيصال ${p.receiptNumber} للبطاقة اللي دفعت بيها. ممكن البنك ياخد كام يوم لحد ما يظهر عندك. والباقة اللي اتدفع لها انتهت.`, ...(p.test ? [TEST_AR] : [])],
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
      subject: "الإضافة وصلت لباقتك في أورفيسترا",
      paragraphs: [
        `أهلًا ${p.name}،`,
        p.feature === "aiCredits" ? `فريقك بقى عنده ${ADDED.ar(p)}. مش بينتهي، وبيتستخدم بعد الرصيد الشهري.` : `فريقك بقى عنده ${ADDED.ar(p)} فوق باقتك، على طول.`,
        `الإيصال ${p.receiptNumber}: ${formatMoney(p.amount, p.currency, "ar")}.`,
        ...(p.test ? [TEST_AR] : []),
      ],
      button: { label: "شوف الإيصال", link: p.link },
    }),
  },
  renewal_due: {
    en: (p) => ({
      subject: p.last ? "Your Orvistra plan ends tomorrow unless you pay" : "Pay for your next Orvistra period",
      paragraphs: [
        `Hi ${p.name},`,
        `Your plan's paid period ends on ${day(p.endsOn, "en")}. To keep it, pay the next ${PERIOD_NAME.en[p.period]} before then, in one payment of ${formatMoney(p.total, p.currency, "en")}:`,
        `${p.packageName}: ${formatMoney(p.planAmount, p.currency, "en")}`,
        ...p.lines.map((line) => `${LINE.en[line.feature]}${line.workspaceName ? ` (${line.workspaceName})` : " (not in use yet)"}: ${formatMoney(line.amount, p.currency, "en")}`),
        ...(p.locking > 0 ? [`${count(p.locking, "en")} ${p.locking === 1 ? "workspace is" : "workspaces are"} not in this payment and will be locked when the new period starts. Nothing is deleted, and you can unlock later.`] : []),
        "If it isn't paid by then, the plan ends and your workspaces are locked. Nothing is deleted.",
      ],
      button: { label: "Pay now", link: p.link },
    }),
    ar: (p) => ({
      subject: p.last ? "باقتك في أورفيسترا هتنتهي بكرة لو ما دفعتش" : "ادفع المدة الجاية في أورفيسترا",
      paragraphs: [
        `أهلًا ${p.name}،`,
        `المدة المدفوعة من باقتك هتنتهي يوم ${day(p.endsOn, "ar")}. عشان تفضل معاك، ادفع المدة الجاية (${PERIOD_NAME.ar[p.period]}) قبل كده في دفعة واحدة بـ ${formatMoney(p.total, p.currency, "ar")}:`,
        `${p.packageName}: ${formatMoney(p.planAmount, p.currency, "ar")}`,
        ...p.lines.map((line) => `${LINE.ar[line.feature]}${line.workspaceName ? ` (${line.workspaceName})` : " (لسه مش مستخدمة)"}: ${formatMoney(line.amount, p.currency, "ar")}`),
        ...(p.locking > 0 ? [`مساحات عمل مش في الدفعة دي وهتتقفل لما المدة الجديدة تبدأ: ${count(p.locking, "ar")}. مفيش حاجة هتتحذف، وتقدر تفتحها بعدين.`] : []),
        "لو ما اتدفعتش لحد وقتها، الباقة هتنتهي ومساحات عملك هتتقفل. مفيش حاجة هتتحذف.",
      ],
      button: { label: "ادفع دلوقتي", link: p.link },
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
      subject: "الإضافة وصلت لباقتك في أورفيسترا",
      paragraphs: [
        `أهلًا ${p.name}،`,
        p.feature === "workspaces" ? "باقتك بقى فيها مكان لمساحة عمل زيادة." : "باقتك بقت بتغطي موقع مساحة عمل زيادة.",
        `إنت دفعت عن الأيام الباقية (${count(p.days, "ar")}) لحد ${day(p.endsOn, "ar")}. بعد كده هتتجدد مع باقتك، إلا لو وقفتها من صفحة الفواتير.`,
        `الإيصال ${p.receiptNumber}: ${formatMoney(p.amount, p.currency, "ar")}.`,
        ...(p.test ? [TEST_AR] : []),
      ],
      button: { label: "شوف الإيصال", link: p.link },
    }),
  },
  refund_refused: {
    en: (p) => ({ subject: "About your refund request", paragraphs: [`Hi ${p.name},`, `We looked at your request for a refund of receipt ${p.receiptNumber} and can't refund it. Reply to this email if you'd like to talk it through.`] }),
    ar: (p) => ({ subject: "بخصوص طلب الاسترداد بتاعك", paragraphs: [`أهلًا ${p.name}،`, `راجعنا طلبك لاسترداد فلوس الإيصال ${p.receiptNumber} ومش هنقدر نرجّعها. رد على الرسالة دي لو حابب نتكلم في الموضوع.`] }),
  },
} satisfies Partial<Catalog>;
