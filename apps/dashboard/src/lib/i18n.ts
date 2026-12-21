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
import { pagesMessages, siteMessages } from "@/modules/site/messages";
import { briefMessages } from "@/modules/brief/messages";
import { settingsMessages } from "@/modules/settings/messages";
import { workspaceMessages } from "@/modules/workspace/messages";
import { campaignsMessages } from "@/modules/campaigns/messages";
import { chatMessages } from "@/modules/chat/messages";
import { calendarMessages } from "@/modules/calendar/messages";
import { channelsMessages } from "@/modules/channels/messages";
import { teamMessages } from "@/modules/team/messages";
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
    label: "Main",
    home: "Home",
    campaigns: "Campaigns",
    team: "Your team",
    calendar: "Calendar",
    channels: "Channels",
    analytics: "Analytics",
    brief: "Your business",
    brand: "Your brand",
    website: "Your website",
    products: "Products",
    orders: "Orders",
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
    "credits.buy": "Select to buy more",
    "credits.perAction": "Each action uses credits for what it costs",
    yourAccount: "Your account",
    sharedAccount: "Shared with you",
    sharedBy: "Shared by {name}",
    "role.owner": "You own this",
    "role.admin": "You're an admin",
    "role.member": "You're a member",
  },
  ar: {
    label: "الرئيسية",
    home: "الرئيسية",
    campaigns: "الحملات",
    team: "فريقك",
    calendar: "التقويم",
    channels: "القنوات",
    analytics: "التحليلات",
    brief: "نشاطك",
    brand: "علامتك",
    website: "موقعك",
    products: "المنتجات",
    orders: "الطلبات",
    shoppers: "المتسوّقون",
    sales: "المبيعات",
    revenue: "الإيرادات",
    discounts: "الخصومات",
    files: "الملفات",
    storage: "التخزين: {used} من {limit} مستخدمة",
    "storage.unlimited": "التخزين: {used} مستخدمة",
    "storage.left": "المتبقي {left}",
    "storage.full": "التخزين ممتلئ. احذف ملفات لإفساح مساحة.",
    members: "الأعضاء",
    workspaces: "مساحات العمل",
    account: "إعدادات الحساب",
    billing: "الفوترة",
    profile: "ملفك الشخصي",
    language: "اللغة",
    userMenu: "قائمتك",
    signOut: "تسجيل الخروج",
    switchWorkspace: "تبديل مساحة العمل",
    addWorkspace: "إضافة مساحة عمل",
    buyWorkspaces: "شراء مساحات عمل إضافية",
    locked: "مقفلة",
    credits: "أرصدة الذكاء الاصطناعي: {count}",
    "credits.unlimited": "أرصدة الذكاء الاصطناعي: غير محدودة",
    "credits.split": "{monthly} هذا الشهر، و{packs} من الحزم",
    "credits.buy": "اختر لشراء المزيد",
    "credits.perAction": "كل إجراء يستخدم رصيدًا بقدر تكلفته",
    yourAccount: "حسابك",
    sharedAccount: "مشترك معك",
    sharedBy: "بمشاركة {name}",
    "role.owner": "أنت المالك",
    "role.admin": "أنت مسؤول",
    "role.member": "أنت عضو",
  },
});

/** Adding at a plan's limit (trial-and-limits.md): the button that replaces the add button. */
const limitsMessages = defineMessages("limits", {
  en: {
    buyMore: "Buy more",
    choosePlan: "Choose a plan",
    ownerBuys: "Your plan's limit is reached. The account's owner can buy more.",
    ownerChooses: "This account has no plan. The account's owner can choose one.",
    notOnSale: "Your plan's limit is reached, and buying more is not open right now.",
  },
  ar: {
    buyMore: "شراء المزيد",
    choosePlan: "اختر خطة",
    ownerBuys: "وصلت خطتك إلى حدها. يمكن لمالك الحساب شراء المزيد.",
    ownerChooses: "لا توجد خطة لهذا الحساب. يمكن لمالك الحساب اختيار خطة.",
    notOnSale: "وصلت خطتك إلى حدها، وشراء المزيد غير متاح الآن.",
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
    "suspended.title": "هذا الحساب موقوف مؤقتًا",
    "suspended.body":
      "أوقف فريقنا هذا الحساب مؤقتًا، لذا لا يمكن لأحد العمل فيه الآن. لا يزال بإمكانك تصدير بياناته أو حذفها، أو مغادرته.",
    "suspended.reason": "السبب: {reason}",
    "suspended.message": "ملاحظة من فريقنا",
    "suspended.contact": "رد على الرسالة التي أرسلناها إلى المالك وسنساعدك في حل الأمر.",
    "suspended.settings": "إعدادات الحساب",
    "suspended.profile": "حساباتك",
    "reason.payment_issue": "هناك مشكلة في دفعة.",
    "reason.terms_violation": "استُخدم بطريقة لا تسمح بها شروطنا.",
    "reason.security_review": "نراجع أمانه.",
    "reason.other": "يحتاج فريقنا إلى التحدث معك.",
    "suppressed.body":
      "رسائلنا إلى {email} لا تصل، لذا توقفنا عن إرسالها. غيّر بريدك من ملفك الشخصي، أو أصلح صندوق البريد وتواصل معنا.",
    "suppressed.profile": "الذهاب إلى ملفك الشخصي",
    "recovery.body":
      "طلب أحدهم من فريقنا استعادة هذا الحساب ونقله إلى بريد آخر. إذا لم تكن أنت، أخبرنا الآن.",
    "recovery.cancel": "لم أكن أنا",
    "recovery.canceled": "تم. ألغينا الطلب.",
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
  catalogMessages,
  ordersMessages,
  discountsMessages,
  revenueMessages,
  settingsMessages,
  workspaceMessages,
);

export type MessageKey = KeysOf<typeof messages>;
