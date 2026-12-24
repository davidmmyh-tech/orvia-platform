import { formatMoney } from "@orvistra/content";
import type { Catalog } from "./types";

/** Custom designs (sites/custom-designs.md): each step that waits on the owner. */
export const designsEmails = {
  design_accepted: {
    en: (p) => ({
      subject: "We'll make your store's design",
      paragraphs:
        p.amount === null
          ? [`Hi ${p.name},`, "Our team accepted your design request. One of your free designs pays for it, so there's nothing to pay: we've started."]
          : [`Hi ${p.name},`, `Our team accepted your design request. The price is ${formatMoney(p.amount, p.currency, "en")}. We start once it's paid; it waits 7 days.`],
      button: { label: p.amount === null ? "Follow your request" : "Pay and start", link: p.link },
    }),
    ar: (p) => ({
      subject: "هنعمل تصميم متجرك",
      paragraphs:
        p.amount === null
          ? [`أهلًا ${p.name}،`, "فريقنا وافق على طلب التصميم بتاعك. واحد من تصميماتك المجانية هيغطيه، فمفيش حاجة تدفعها: إحنا بدأنا."]
          : [`أهلًا ${p.name}،`, `فريقنا وافق على طلب التصميم بتاعك. السعر ${formatMoney(p.amount, p.currency, "ar")}. هنبدأ أول ما يتدفع، والطلب هيستنى 7 أيام.`],
      button: { label: p.amount === null ? "تابع طلبك" : "ادفع ونبدأ", link: p.link },
    }),
  },
  design_declined: {
    en: (p) => ({
      subject: "About your design request",
      paragraphs: [`Hi ${p.name},`, "Our team looked at your design request and won't be making it as a new design.", `Their note: ${p.reason}`, "Nothing was charged."],
      button: { label: "See your request", link: p.link },
    }),
    ar: (p) => ({
      subject: "بخصوص طلب التصميم بتاعك",
      paragraphs: [`أهلًا ${p.name}،`, "فريقنا بص على طلب التصميم بتاعك ومش هيعمله كتصميم جديد.", `ملاحظتهم: ${p.reason}`, "مفيش أي حاجة اتدفعت."],
      button: { label: "شوف طلبك", link: p.link },
    }),
  },
  design_ready: {
    en: (p) => ({
      subject: "Your store's design is ready",
      paragraphs: [`Hi ${p.name},`, "Your design is ready. See your own store in it, then switch to it when you like. You can ask for one round of changes first."],
      button: { label: "See your design", link: p.link },
    }),
    ar: (p) => ({
      subject: "تصميم متجرك جاهز",
      paragraphs: [`أهلًا ${p.name}،`, "التصميم بتاعك جاهز. شوف متجرك بيه، وبعدين حوّل عليه وقت ما تحب. تقدر تطلب تعديلات مرة واحدة قبلها."],
      button: { label: "شوف التصميم", link: p.link },
    }),
  },
} satisfies Partial<Catalog>;
