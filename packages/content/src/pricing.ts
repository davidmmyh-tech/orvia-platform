import type { LocalizedText } from "./types";

/**
 * PLACEHOLDER pricing. Prices and plan contents are not real; they exist to
 * build and test the pricing section. Replace with the NestJS API later.
 */

export type PricingPlan = {
  id: string;
  name: LocalizedText;
  price: number;
  currency: "USD";
  period: LocalizedText;
  description: LocalizedText;
  features: LocalizedText[];
  cta: LocalizedText;
  highlighted?: boolean;
};

export type Pricing = {
  title: LocalizedText;
  subtitle: LocalizedText;
  badge: LocalizedText;
  plans: PricingPlan[];
};

const month: LocalizedText = { en: "/ month", ar: "/ شهريًا" };

const pricing: Pricing = {
  title: { en: "Simple pricing", ar: "أسعار واضحة" },
  subtitle: {
    en: "Start with one specialist. Add roles as you grow. Cancel any time.",
    ar: "ابدأ بمتخصص واحد، وأضف الأدوار مع نموك. ألغِ في أي وقت.",
  },
  badge: { en: "Most popular", ar: "الأكثر طلبًا" },
  plans: [
    {
      id: "starter",
      name: { en: "Starter", ar: "البداية" },
      price: 49,
      currency: "USD",
      period: month,
      description: { en: "One specialist for a focused job.", ar: "متخصص واحد لمهمة محددة." },
      features: [
        { en: "1 agent of your choice", ar: "وكيل واحد من اختيارك" },
        { en: "Shared brand brief", ar: "موجز علامة تجارية مشترك" },
        { en: "Approval inbox", ar: "صندوق الموافقات" },
      ],
      cta: { en: "Start with Starter", ar: "ابدأ بالبداية" },
    },
    {
      id: "team",
      name: { en: "Team", ar: "الفريق" },
      price: 149,
      currency: "USD",
      period: month,
      description: { en: "A small team that plans and ships together.", ar: "فريق صغير يخطط وينفذ معًا." },
      features: [
        { en: "Up to 4 agents", ar: "حتى ٤ وكلاء" },
        { en: "Campaign planning by the Strategist", ar: "تخطيط الحملات من المخطط الاستراتيجي" },
        { en: "Approval inbox and team room", ar: "صندوق الموافقات وغرفة الفريق" },
      ],
      cta: { en: "Build your team", ar: "ابنِ فريقك" },
      highlighted: true,
    },
    {
      id: "studio",
      name: { en: "Studio", ar: "الاستوديو" },
      price: 349,
      currency: "USD",
      period: month,
      description: { en: "The whole team, for growing brands.", ar: "الفريق كاملًا للعلامات النامية." },
      features: [
        { en: "All 6 agents", ar: "جميع الوكلاء الستة" },
        { en: "Analyst reports and next tests", ar: "تقارير المحلل والتجارب التالية" },
        { en: "Priority support", ar: "دعم ذو أولوية" },
      ],
      cta: { en: "Talk to us", ar: "تحدث معنا" },
    },
  ],
};

/**
 * Simulates a server-side API call. In the static build it runs on the server
 * during `next build`, and its result is baked into the HTML.
 * Later: replace the body with `fetch(`${API_URL}/pricing`)` to the NestJS API.
 */
export async function getPricing(): Promise<Pricing> {
  await new Promise((resolve) => setTimeout(resolve, 300));
  return structuredClone(pricing);
}
