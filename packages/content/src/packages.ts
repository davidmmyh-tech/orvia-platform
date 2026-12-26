import type { PublicPackages } from "./billing.ts";
import { DEFAULT_CUSTOM_DESIGNS_TEXT, DEFAULT_LIMITS_TEXT } from "./schemas.ts";

/**
 * PLACEHOLDER pricing section. Names, prices, limits and card copy are not real; they exist to
 * build and test the pricing section. The landing uses them when CMS_API_URL is not set. Real
 * packages and the section's text are entered by staff in the admin (/packages), never here.
 * Arabic needs native review.
 */
export const localPackages: PublicPackages = {
  text: {
    title: { en: "Simple pricing", ar: "أسعار واضحة" },
    subtitle: {
      en: "Every plan includes every role on your team. Choose by how much work you need.",
      ar: "كل باقة فيها كل أدوار فريقك. اختار على قد الشغل اللي محتاجه.",
    },
    badge: { en: "Most popular", ar: "الأكتر طلبًا" },
    switchLabels: { period: { en: "Billing period", ar: "مدة الاشتراك" } },
    periods: {
      month_1: { label: { en: "Monthly", ar: "شهري" }, suffix: { en: "/ month", ar: "/ في الشهر" } },
      month_3: { label: { en: "3 months", ar: "٣ شهور" }, suffix: { en: "/ 3 months", ar: "/ ٣ شهور" } },
      month_6: { label: { en: "6 months", ar: "٦ شهور" }, suffix: { en: "/ 6 months", ar: "/ ٦ شهور" } },
      month_12: { label: { en: "Yearly", ar: "سنوي" }, suffix: { en: "/ year", ar: "/ في السنة" } },
    },
    saving: { en: "Save {percent}% · {amount}", ar: "وفّر {percent}٪ · {amount}" },
    storage: {
      limited: { en: "{size} of storage", ar: "مساحة تخزين {size}" },
      unlimited: { en: "Unlimited storage", ar: "مساحة تخزين من غير حد" },
    },
    includes: {
      marketing: { en: "Your marketing team and social posting", ar: "فريق التسويق بتاعك والنشر على السوشيال ميديا" },
      website: { en: "Store websites included: {count}", ar: "مواقع المتاجر اللي في الباقة: {count}" },
      ownDomain: { en: "Your store at your own domain", ar: "متجرك على الدومين بتاعك" },
      customDesigns: DEFAULT_CUSTOM_DESIGNS_TEXT,
    },
    limits: DEFAULT_LIMITS_TEXT,
  },
  packages: [
    {
      id: "00000000-0000-4000-8000-000000000001",
      key: "starter",
      name: { en: "Starter", ar: "البداية" },
      description: { en: "For one brand getting started.", ar: "لعلامة واحدة لسه بتبدأ." },
      limits: { users: { unlimited: false, max: 2 }, workspaces: { unlimited: false, max: 1 }, aiCredits: { unlimited: false, max: 500 }, storageMb: { unlimited: false, max: 1_024 } },
      rollover: { enabled: false, cap: null },
      websitesCovered: 0,
      includesMarketing: true,
      includesOwnDomain: false,
      customDesigns: 0,
      kind: "marketing",
      prices: [
        { period: "month_1", amount: 150_000, currency: "EGP" },
        { period: "month_12", amount: 1_500_000, currency: "EGP" },
      ],
      extras: { workspaces: null, websites: null, aiCredits: null },
      card: {
        features: [
          { en: "Every role on your team", ar: "كل أدوار فريقك" },
          { en: "Shared brand brief", ar: "ملخص نشاط مشترك للفريق كله" },
          { en: "Approval inbox", ar: "صندوق الموافقات" },
        ],
        cta: { en: "Start with Starter", ar: "ابدأ بباقة البداية" },
        highlighted: false,
      },
    },
    {
      id: "00000000-0000-4000-8000-000000000002",
      key: "team",
      name: { en: "Team", ar: "الفريق" },
      description: { en: "For a few brands and the people who run them.", ar: "لكذا علامة والناس اللي بتديرها." },
      limits: { users: { unlimited: false, max: 5 }, workspaces: { unlimited: false, max: 3 }, aiCredits: { unlimited: false, max: 2_000 }, storageMb: { unlimited: false, max: 5_120 } },
      rollover: { enabled: true, cap: 1_000 },
      websitesCovered: 0,
      includesMarketing: true,
      includesOwnDomain: false,
      customDesigns: 0,
      kind: "marketing",
      prices: [
        { period: "month_1", amount: 450_000, currency: "EGP" },
        { period: "month_3", amount: 1_215_000, currency: "EGP" },
        { period: "month_12", amount: 4_500_000, currency: "EGP" },
      ],
      extras: { workspaces: null, websites: null, aiCredits: null },
      card: {
        features: [
          { en: "Every role on your team", ar: "كل أدوار فريقك" },
          { en: "Campaign planning in the Team chat", ar: "تخطيط حملاتك في شات الفريق" },
          { en: "Approval inbox and team room", ar: "صندوق الموافقات وغرفة الفريق" },
        ],
        cta: { en: "Build your team", ar: "ابني فريقك" },
        highlighted: true,
      },
    },
    {
      id: "00000000-0000-4000-8000-000000000003",
      key: "studio",
      name: { en: "Studio", ar: "الاستوديو" },
      description: { en: "More room for growing brands.", ar: "مساحة أكبر للعلامات اللي بتكبر." },
      limits: { users: { unlimited: true }, workspaces: { unlimited: false, max: 10 }, aiCredits: { unlimited: false, max: 6_000 }, storageMb: { unlimited: false, max: 20_480 } },
      rollover: { enabled: true, cap: 3_000 },
      websitesCovered: 0,
      includesMarketing: true,
      includesOwnDomain: false,
      customDesigns: 0,
      kind: "marketing",
      prices: [
        { period: "month_1", amount: 1_050_000, currency: "EGP" },
        { period: "month_12", amount: 10_500_000, currency: "EGP" },
      ],
      extras: { workspaces: null, websites: null, aiCredits: null },
      card: {
        features: [
          { en: "Every role on your team", ar: "كل أدوار فريقك" },
          { en: "Approval inbox and team room", ar: "صندوق الموافقات وغرفة الفريق" },
          { en: "Priority support", ar: "أولوية في الدعم" },
        ],
        cta: { en: "Talk to us", ar: "كلمنا" },
        highlighted: false,
      },
    },
  ],
  // The free account: placeholder numbers; the API answers staff's settings (billing/free-account.md).
  free: { users: 1, workspaces: 1, aiCredits: 200, storageMb: 100 },
  vatNote: { en: "[Placeholder] What prices include is confirmed before launch.", ar: "[مؤقت] هنأكد الأسعار شاملة إيه قبل الإطلاق." },
  subscriptionsOpen: true,
};
