import { defineMessages, type KeysOf } from "@orvistra/i18n";
import { createI18n } from "@orvistra/i18n/react";
// messages.ts is a module's second public entry (eslint module-boundaries): a leaf file, so
// importing it never puts this file in an import cycle with the module's pages.
import { accountMessages } from "@/modules/account/messages";
import { analyticsMessages } from "@/modules/analytics/messages";
import { authMessages } from "@/modules/auth/messages";
import { billingMessages } from "@/modules/billing/messages";
import { brandMessages } from "@/modules/brand/messages";
import { catalogMessages, discountsMessages, ordersMessages, revenueMessages } from "@/modules/catalog/messages";
import { inboxMessages } from "@/modules/inbox/messages";
import { supportMessages } from "@/modules/support/messages";
import { onboardingMessages } from "@/modules/onboarding/messages";
import { designMessages, ownDomainMessages, pagesMessages, siteMessages, templateMessages } from "@/modules/site/messages";
import { briefMessages } from "@/modules/brief/messages";
import { settingsMessages } from "@/modules/settings/messages";
import { workspaceMessages } from "@/modules/workspace/messages";
import { campaignsMessages } from "@/modules/campaigns/messages";
import { chatMessages } from "@/modules/chat/messages";
import { calendarMessages } from "@/modules/calendar/messages";
import { channelsMessages } from "@/modules/channels/messages";
import { teamMessages } from "@/modules/team/messages";
import { feedbackMessages } from "./feedback/feedback-messages";
import { homeMessages } from "./home/home-messages";
import { roleMessages } from "./roles/role-messages";
import { libraryMessages } from "./files/library-messages";
import { modelMessages } from "./model/model-messages";

/** App shell strings. Arabic copy needs native review before launch. */
const appMessages = defineMessages("app", {
  en: { name: "Orvistra" },
  ar: { name: "أورفيسترا" },
});

const navMessages = defineMessages("nav", {
  en: {
    "search.workspace": "This workspace",
    "search.sections": "Inside a page",
    "search.account": "Your account",
    "search.workspaces": "Your workspaces",
    "search.actions": "Actions",
    "search.open": "Open",
    "search.newChat": "New chat",
    "search.plans": "Plans",
    "search.theme": "Switch light and dark",
    "search.language.en": "Switch to English",
    "search.language.ar": "Switch to Arabic",
    "search.websiteEditor": "Site editor",
    "search.websitePages": "Store pages",
    "search.websiteTemplates": "Store templates",
    "search.websiteDesign": "Custom design",
    "search.storeSettings": "Store settings",
    "search.shipping": "Shipping",
    "search.payments": "Online payment",
    label: "Main",
    "group.work": "Work",
    "group.social": "Social",
    "group.store": "Store",
    "group.selling": "Selling",
    "group.setup": "Setup",
    dashboard: "Dashboard",
    chat: "Chat",
    campaigns: "Campaigns",
    team: "Your team",
    tasks: "Tasks",
    calendar: "Calendar",
    channels: "Channels",
    analytics: "Analytics",
    brief: "Your business",
    brand: "Your brand",
    website: "Your website",
    products: "Products",
    orders: "Orders",
    messages: "Messages",
    shoppers: "Shoppers",
    sales: "Sales",
    revenue: "Revenue",
    discounts: "Discounts",
    files: "Files",
    storage: "Storage: {used} of {limit} used",
    "storage.unlimited": "Storage: {used} used",
    "storage.left": "{left} left",
    "storage.full": "Storage is full. Remove files to make room.",
    members: "Members",
    workspaces: "Workspaces",
    account: "Account settings",
    billing: "Billing",
    profile: "Your profile",
    language: "Language",
    userMenu: "Your menu",
    signOut: "Sign out",
    switchWorkspace: "Switch workspace",
    addWorkspace: "Add workspace",
    buyWorkspaces: "Buy more workspaces",
    locked: "Locked",
    credits: "AI credits: {count}",
    "credits.unlimited": "AI credits: unlimited",
    "credits.split": "{monthly} this month, {packs} from packs",
    "credits.perAction": "Each action uses credits for what it costs",
    "usage.attention": "Needs your attention",
    "usage.free": "Free",
    "usage.ended": "Plan ended",
    "usage.credits": "AI credits",
    "usage.storage": "Storage",
    "usage.buy": "Buy credits",
    "usage.files": "Open files",
    yourAccount: "Your account",
    sharedAccount: "Shared with you",
    sharedBy: "Shared by {name}",
    "role.owner": "You own this",
    "role.admin": "You're an admin",
    "role.member": "You're a member",
  },
  ar: {
    "search.workspace": "مساحة الشغل دي",
    "search.sections": "جوّه صفحة",
    "search.account": "حسابك",
    "search.workspaces": "مساحات شغلك",
    "search.actions": "حاجات تعملها",
    "search.open": "افتح",
    "search.newChat": "محادثة جديدة",
    "search.plans": "الباقات",
    "search.theme": "بدّل بين الفاتح والغامق",
    "search.language.en": "حوّل للإنجليزي",
    "search.language.ar": "حوّل للعربي",
    "search.websiteEditor": "محرر الموقع",
    "search.websitePages": "صفحات المتجر",
    "search.websiteTemplates": "قوالب المتجر",
    "search.websiteDesign": "تصميم خاص",
    "search.storeSettings": "إعدادات المتجر",
    "search.shipping": "الشحن",
    "search.payments": "الدفع أونلاين",
    label: "الرئيسية",
    "group.work": "الشغل",
    "group.social": "السوشيال ميديا",
    "group.store": "المتجر",
    "group.selling": "البيع",
    "group.setup": "التجهيز",
    dashboard: "الداشبورد",
    chat: "الشات",
    campaigns: "الحملات",
    team: "فريقك",
    tasks: "المهام",
    calendar: "التقويم",
    channels: "القنوات",
    analytics: "التحليلات",
    brief: "نشاطك",
    brand: "علامتك",
    website: "موقعك",
    products: "المنتجات",
    orders: "الطلبات",
    messages: "الرسايل",
    shoppers: "المتسوقين",
    sales: "المبيعات",
    revenue: "الإيرادات",
    discounts: "الخصومات",
    files: "الملفات",
    storage: "التخزين: مستخدم {used} من {limit}",
    "storage.unlimited": "التخزين: مستخدم {used}",
    "storage.left": "فاضل {left}",
    "storage.full": "مساحة التخزين اتملت. شيل ملفات عشان تفضّي مكان.",
    members: "الأعضاء",
    workspaces: "مساحات العمل",
    account: "إعدادات الحساب",
    billing: "الفواتير",
    profile: "ملفك الشخصي",
    language: "اللغة",
    userMenu: "قائمتك",
    signOut: "تسجيل الخروج",
    switchWorkspace: "غيّر مساحة العمل",
    addWorkspace: "ضيف مساحة عمل",
    buyWorkspaces: "اشتري مساحات عمل زيادة",
    locked: "مقفولة",
    credits: "رصيد الذكاء الاصطناعي: {count}",
    "credits.unlimited": "رصيد الذكاء الاصطناعي: من غير حد",
    "credits.split": "{monthly} الشهر ده، و{packs} من الحزم",
    "credits.perAction": "كل حاجة بتتعمل بتاخد من الرصيد على قد تكلفتها",
    "usage.attention": "محتاج تبص عليه",
    "usage.free": "مجاني",
    "usage.ended": "الباقة خلصت",
    "usage.credits": "رصيد الذكاء الاصطناعي",
    "usage.storage": "التخزين",
    "usage.buy": "اشتري رصيد",
    "usage.files": "افتح الملفات",
    yourAccount: "حسابك",
    sharedAccount: "متشارك معاك",
    sharedBy: "{name} شاركه معاك",
    "role.owner": "إنت مالك الحساب",
    "role.admin": "إنت مسؤول",
    "role.member": "إنت عضو",
  },
});

/** Adding at a plan's limit (free-account.md): the button that replaces the add button. */
const limitsMessages = defineMessages("limits", {
  en: {
    buyMore: "Buy more",
    choosePlan: "Choose a plan",
    ownerBuys: "Your plan's limit is reached. The account's owner can buy more.",
    ownerChooses: "This account has no plan. The account's owner can choose one.",
    notOnSale: "Your plan's limit is reached, and buying more is not open right now.",
  },
  ar: {
    buyMore: "اشتري زيادة",
    choosePlan: "اختار باقة",
    ownerBuys: "باقتك وصلت للحد بتاعها. مالك الحساب يقدر يشتري زيادة.",
    ownerChooses: "الحساب ده مفيهوش باقة. مالك الحساب يقدر يختار واحدة.",
    notOnSale: "باقتك وصلت للحد بتاعها، وشراء الزيادة مش متاح دلوقتي.",
  },
});

/** Account state shown across the app: suspension, stopped emails, recovery requests. */
const statusMessages = defineMessages("status", {
  en: {
    "suspended.title": "This account is paused",
    "suspended.body":
      "Our team paused this account, so nobody can work in it for now. You can still export or delete its data, or leave it.",
    "suspended.reason": "Why: {reason}",
    "suspended.message": "A note from our team",
    "suspended.contact": "Reply to the email we sent the owner, and we'll help sort it out.",
    "suspended.settings": "Account settings",
    "suspended.profile": "Your accounts",
    "reason.payment_issue": "There's a problem with a payment.",
    "reason.terms_violation": "It was used in a way our terms don't allow.",
    "reason.security_review": "We're checking its security.",
    "reason.other": "Our team needs to talk with you.",
    "suppressed.body":
      "Our emails to {email} aren't arriving, so we stopped sending them. Change your email in your profile, or fix the mailbox and contact us.",
    "suppressed.profile": "Go to your profile",
    "recovery.body":
      "Someone asked our team to recover this account and move it to another email. If this wasn't you, tell us now.",
    "recovery.cancel": "This wasn't me",
    "recovery.canceled": "Done. We canceled the request.",
  },
  ar: {
    "suspended.title": "الحساب ده متوقف مؤقتًا",
    "suspended.body":
      "فريقنا وقّف الحساب ده مؤقتًا، فمحدش يقدر يشتغل فيه دلوقتي. لسه تقدر تصدّر بياناته أو تحذفها، أو تسيب الحساب.",
    "suspended.reason": "السبب: {reason}",
    "suspended.message": "ملاحظة من فريقنا",
    "suspended.contact": "رد على الإيميل اللي بعتناه لمالك الحساب، وهنساعد في حل الموضوع.",
    "suspended.settings": "إعدادات الحساب",
    "suspended.profile": "حساباتك",
    "reason.payment_issue": "فيه مشكلة في دفعة.",
    "reason.terms_violation": "الحساب اتستخدم بطريقة شروطنا ما بتسمحش بيها.",
    "reason.security_review": "بنراجع أمان الحساب.",
    "reason.other": "فريقنا محتاج يتكلم معاك.",
    "suppressed.body":
      "الإيميلات اللي بنبعتها على {email} مش بتوصل، فوقّفنا إرسالها. غيّر بريدك الإلكتروني من ملفك الشخصي، أو صلّح صندوق البريد وتواصل معانا.",
    "suppressed.profile": "روح لملفك الشخصي",
    "recovery.body":
      "حد طلب من فريقنا يسترجع الحساب ده وينقله لبريد تاني. لو مش إنت، قول لنا دلوقتي.",
    "recovery.cancel": "مش أنا",
    "recovery.canceled": "تمام. لغينا الطلب.",
  },
});

export const { I18nProvider, useT, messages } = createI18n(
  appMessages,
  navMessages,
  limitsMessages,
  statusMessages,
  libraryMessages,
  modelMessages,
  accountMessages,
  campaignsMessages,
  roleMessages,
  feedbackMessages,
  teamMessages,
  calendarMessages,
  channelsMessages,
  analyticsMessages,
  chatMessages,
  authMessages,
  billingMessages,
  briefMessages,
  brandMessages,
  siteMessages,
  pagesMessages,
  ownDomainMessages,
  templateMessages,
  designMessages,
  catalogMessages,
  ordersMessages,
  discountsMessages,
  revenueMessages,
  inboxMessages,
  supportMessages,
  onboardingMessages,
  settingsMessages,
  workspaceMessages,
  homeMessages,
);

export type MessageKey = KeysOf<typeof messages>;
