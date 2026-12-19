import type { Catalog } from "./types";

/** A workspace's store: what staff did to it (sites/abuse-controls.md). Staff's reason is never in an email. */
export const sitesEmails = {
  store_suspended: {
    en: (p) => ({
      subject: "Your store was suspended",
      paragraphs: [`Hi ${p.name},`, `Our team suspended the store of ${p.workspace} (${p.address}). Visitors can no longer open it, and its preview link has stopped.`, "Nothing was deleted. To ask why, or to ask us to look again, reply to this email."],
    }),
    ar: (p) => ({
      subject: "تم إيقاف متجرك",
      paragraphs: [`مرحبًا ${p.name}،`, `أوقف فريقنا متجر ${p.workspace} (${p.address}). لم يعد الزوار يستطيعون فتحه، وتوقف رابط معاينته.`, "لم يُحذف شيء. لتسأل عن السبب أو لتطلب منا المراجعة مرة أخرى، ردّ على هذه الرسالة."],
    }),
  },
  store_restored: {
    en: (p) => ({
      subject: "Your store is no longer suspended",
      paragraphs: [`Hi ${p.name},`, `Our team lifted the suspension of the store of ${p.workspace} (${p.address}). It is as it was before: if it was published, visitors can open it again.`],
    }),
    ar: (p) => ({
      subject: "لم يعد متجرك موقوفًا",
      paragraphs: [`مرحبًا ${p.name}،`, `رفع فريقنا الإيقاف عن متجر ${p.workspace} (${p.address}). عاد كما كان: إن كان منشورًا، يستطيع الزوار فتحه من جديد.`],
    }),
  },
  store_address_taken_back: {
    en: (p) => ({
      subject: "Your store needs a new address",
      paragraphs: [
        `Hi ${p.name},`,
        `Our team took back the address ${p.address} from the store of ${p.workspace}, because it can be mistaken for a name that belongs to someone else.`,
        "Your store is now a draft and nothing in it was deleted. Choose a new address on your website page, then publish it again.",
        "If you think this is a mistake, reply to this email.",
      ],
    }),
    ar: (p) => ({
      subject: "متجرك يحتاج إلى عنوان جديد",
      paragraphs: [
        `مرحبًا ${p.name}،`,
        `استعاد فريقنا العنوان ${p.address} من متجر ${p.workspace}، لأنه قد يُخلط باسم يخص جهة أخرى.`,
        "متجرك الآن مسودة ولم يُحذف منه شيء. اختر عنوانًا جديدًا من صفحة موقعك ثم انشره من جديد.",
        "إن رأيت أن في ذلك خطأ، ردّ على هذه الرسالة.",
      ],
    }),
  },
} satisfies Partial<Catalog>;
