import type { Catalog } from "./types";

/** Orvistra's support (support-chat.md): that an answer waits, never what it says. */
export const supportEmails = {
  support_replied: {
    en: (p) => ({
      subject: "Orvistra support answered you",
      paragraphs: [`Hi ${p.name},`, "Our support team answered your question. Open the dashboard to read it and reply."],
      button: { label: "Read the answer", link: p.link },
    }),
    ar: (p) => ({
      subject: "دعم أورفيسترا رد عليك",
      paragraphs: [`أهلًا ${p.name}،`, "فريق الدعم رد على سؤالك. افتح لوحة التحكم عشان تقرا الرد وترد."],
      button: { label: "اقرا الرد", link: p.link },
    }),
  },
} satisfies Partial<Catalog>;
