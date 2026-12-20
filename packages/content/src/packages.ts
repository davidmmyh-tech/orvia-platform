import type { PublicPackages } from "./billing.ts";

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
      ar: "كل باقة تشمل كل أدوار فريقك. اختر بحسب حجم العمل الذي تحتاجه.",
    },
    badge: { en: "Most popular", ar: "الأكثر طلبًا" },
    switchLabels: { region: { en: "Prices for", ar: "الأسعار في" }, period: { en: "Billing period", ar: "مدة الاشتراك" } },
    regions: {
      egypt: { en: "Egypt · EGP", ar: "مصر · جنيه مصري" },
      global: { en: "Other countries · USD", ar: "دول أخرى · دولار أمريكي" },
    },
    periods: {
      month_1: { label: { en: "Monthly", ar: "شهري" }, suffix: { en: "/ month", ar: "/ شهريًا" } },
      month_3: { label: { en: "3 months", ar: "٣ أشهر" }, suffix: { en: "/ 3 months", ar: "/ ٣ أشهر" } },
      month_6: { label: { en: "6 months", ar: "٦ أشهر" }, suffix: { en: "/ 6 months", ar: "/ ٦ أشهر" } },
      month_12: { label: { en: "Yearly", ar: "سنوي" }, suffix: { en: "/ year", ar: "/ سنويًا" } },
    },
    saving: { en: "Save {percent}% · {amount}", ar: "وفّر {percent}٪ · {amount}" },
    storage: {
      limited: { en: "{mb} MB of storage", ar: "{mb} ميغابايت من مساحة التخزين" },
      unlimited: { en: "Unlimited storage", ar: "مساحة تخزين غير محدودة" },
    },
    includes: {
      marketing: { en: "Your marketing team and social posting", ar: "فريق التسويق والنشر على وسائل التواصل" },
      website: { en: "Store websites included: {count}", ar: "مواقع المتاجر المشمولة: {count}" },
    },
  },
  packages: [
    {
      id: "00000000-0000-4000-8000-000000000001",
      key: "starter",
      name: { en: "Starter", ar: "البداية" },
      description: { en: "For one brand getting started.", ar: "لعلامة واحدة في بدايتها." },
      limits: { users: { unlimited: false, max: 2 }, workspaces: { unlimited: false, max: 1 }, aiCredits: { unlimited: false, max: 500 }, storageMb: { unlimited: false, max: 1_024 } },
      rollover: { enabled: false, cap: null },
      websitesCovered: 0,
      includesMarketing: true,
      kind: "marketing",
      prices: [
        { region: "egypt", period: "month_1", amount: 150_000, currency: "EGP" },
        { region: "egypt", period: "month_12", amount: 1_500_000, currency: "EGP" },
        { region: "global", period: "month_1", amount: 4_900, currency: "USD" },
        { region: "global", period: "month_12", amount: 49_000, currency: "USD" },
      ],
      card: {
        features: [
          { en: "Every role on your team", ar: "كل أدوار فريقك" },
          { en: "Shared brand brief", ar: "موجز علامة تجارية مشترك" },
          { en: "Approval inbox", ar: "صندوق الموافقات" },
        ],
        cta: { en: "Start with Starter", ar: "ابدأ بالبداية" },
        highlighted: false,
      },
    },
    {
      id: "00000000-0000-4000-8000-000000000002",
      key: "team",
      name: { en: "Team", ar: "الفريق" },
      description: { en: "For a few brands and the people who run them.", ar: "لعدة علامات ومن يديرونها." },
      limits: { users: { unlimited: false, max: 5 }, workspaces: { unlimited: false, max: 3 }, aiCredits: { unlimited: false, max: 2_000 }, storageMb: { unlimited: false, max: 5_120 } },
      rollover: { enabled: true, cap: 1_000 },
      websitesCovered: 0,
      includesMarketing: true,
      kind: "marketing",
      prices: [
        { region: "egypt", period: "month_1", amount: 450_000, currency: "EGP" },
        { region: "egypt", period: "month_3", amount: 1_215_000, currency: "EGP" },
        { region: "egypt", period: "month_12", amount: 4_500_000, currency: "EGP" },
        { region: "global", period: "month_1", amount: 14_900, currency: "USD" },
        { region: "global", period: "month_3", amount: 39_900, currency: "USD" },
        { region: "global", period: "month_12", amount: 149_000, currency: "USD" },
      ],
      card: {
        features: [
          { en: "Every role on your team", ar: "كل أدوار فريقك" },
          { en: "Campaign planning by the Strategist", ar: "تخطيط الحملات من المخطط الاستراتيجي" },
          { en: "Approval inbox and team room", ar: "صندوق الموافقات وغرفة الفريق" },
        ],
        cta: { en: "Build your team", ar: "ابنِ فريقك" },
        highlighted: true,
      },
    },
    {
      id: "00000000-0000-4000-8000-000000000003",
      key: "studio",
      name: { en: "Studio", ar: "الاستوديو" },
      description: { en: "More room for growing brands.", ar: "مساحة أكبر للعلامات النامية." },
      limits: { users: { unlimited: true }, workspaces: { unlimited: false, max: 10 }, aiCredits: { unlimited: false, max: 6_000 }, storageMb: { unlimited: false, max: 20_480 } },
      rollover: { enabled: true, cap: 3_000 },
      websitesCovered: 0,
      includesMarketing: true,
      kind: "marketing",
      prices: [
        { region: "egypt", period: "month_1", amount: 1_050_000, currency: "EGP" },
        { region: "egypt", period: "month_12", amount: 10_500_000, currency: "EGP" },
        { region: "global", period: "month_1", amount: 34_900, currency: "USD" },
        { region: "global", period: "month_12", amount: 349_000, currency: "USD" },
      ],
      card: {
        features: [
          { en: "Every role on your team", ar: "كل أدوار فريقك" },
          { en: "Approval inbox and team room", ar: "صندوق الموافقات وغرفة الفريق" },
          { en: "Priority support", ar: "دعم ذو أولوية" },
        ],
        cta: { en: "Talk to us", ar: "تحدث معنا" },
        highlighted: false,
      },
    },
  ],
  // The trial is set by staff; locally, without the API, the landing shows no trial card.
  trial: null,
  vatNotes: {
    egypt: { en: "[Placeholder] What prices include is confirmed before launch.", ar: "[مؤقت] يُؤكَّد ما تشمله الأسعار قبل الإطلاق." },
    global: { en: "[Placeholder] What prices include is confirmed before launch.", ar: "[مؤقت] يُؤكَّد ما تشمله الأسعار قبل الإطلاق." },
  },
};
