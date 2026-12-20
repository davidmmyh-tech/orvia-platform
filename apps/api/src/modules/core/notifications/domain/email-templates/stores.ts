import type { Catalog, Copy, EmailParams } from "./types";

/**
 * Emails sent for a store about an order (docs/features/commerce/orders.md): to the shopper at
 * each step they wait on, and to the store's owner when an order arrives. Sent under the store's
 * name, replying to the merchant; the last line always says Orvistra sent it for the store.
 * Amounts arrive written in the reader's language.
 */
type Mail = EmailParams["store_order_received"];

const linesEn = (p: Mail) => [...p.lines.map((line) => `${String(line.quantity)} × ${line.title}: ${line.total}`), `Total: ${p.total}`];
const linesAr = (p: Mail) => [...p.lines.map((line) => `${String(line.quantity)} × ${line.title}: ${line.total}`), `الإجمالي: ${p.total}`];
const footEn = (p: { store: string }) => `This email was sent for ${p.store} by Orvistra. To ask about your order, reply to it.`;
const footAr = (p: { store: string }) => `أُرسلت هذه الرسالة نيابةً عن ${p.store} عبر Orvistra. للسؤال عن طلبك، ردّ عليها.`;
const track = { en: "See your order", ar: "اعرض طلبك" } as const;

const shopperEn = (p: Mail, subject: string, said: string[]): Copy => ({ subject: `${p.store}: ${subject}`, paragraphs: [`Hi ${p.shopper},`, ...said, ...linesEn(p), footEn(p)], button: { label: track.en, link: p.link } });
const shopperAr = (p: Mail, subject: string, said: string[]): Copy => ({ subject: `${p.store}: ${subject}`, paragraphs: [`مرحبًا ${p.shopper}،`, ...said, ...linesAr(p), footAr(p)], button: { label: track.ar, link: p.link } });

const ENDED_EN = { cancelled: "was cancelled", declined: "was declined by the store", refused_at_delivery: "was refused at delivery", returned: "was returned" } as const;
const ENDED_AR = { cancelled: "أُلغي", declined: "رفضه المتجر", refused_at_delivery: "رُفض عند التسليم", returned: "أُعيد" } as const;

export const storesEmails = {
  store_order_received: {
    en: (p) => shopperEn(p, `we received your order ${p.reference}`, [`We received your order ${p.reference}. The store will confirm it soon. You pay in cash when it reaches you.`]),
    ar: (p) => shopperAr(p, `استلمنا طلبك ${p.reference}`, [`استلمنا طلبك ${p.reference}. سيؤكده المتجر قريبًا. تدفع نقدًا عند استلامه.`]),
  },
  store_order_approved: {
    en: (p) => shopperEn(p, `your order ${p.reference} is confirmed`, [`The store confirmed your order ${p.reference} and is preparing it.`]),
    ar: (p) => shopperAr(p, `تم تأكيد طلبك ${p.reference}`, [`أكّد المتجر طلبك ${p.reference} ويجهّزه الآن.`]),
  },
  store_order_shipped: {
    en: (p) => shopperEn(p, `your order ${p.reference} is on its way`, [`Your order ${p.reference} is on its way.`, ...(p.courier ? [`It is with ${p.courier}${p.trackingNumber ? `, number ${p.trackingNumber}` : ""}.`] : [])]),
    ar: (p) => shopperAr(p, `طلبك ${p.reference} في الطريق إليك`, [`طلبك ${p.reference} في الطريق إليك.`, ...(p.courier ? [`مع ${p.courier}${p.trackingNumber ? `، رقم الشحنة ${p.trackingNumber}` : ""}.`] : [])]),
  },
  store_order_delivered: {
    en: (p) => shopperEn(p, `your order ${p.reference} was delivered`, [`Your order ${p.reference} was delivered. Thank you for shopping with ${p.store}.`]),
    ar: (p) => shopperAr(p, `تم تسليم طلبك ${p.reference}`, [`تم تسليم طلبك ${p.reference}. شكرًا لتسوقك من ${p.store}.`]),
  },
  store_order_changed: {
    en: (p) => shopperEn(p, `your order ${p.reference} was changed`, [`The store changed your order ${p.reference}. This is your order now:`]),
    ar: (p) => shopperAr(p, `تم تعديل طلبك ${p.reference}`, [`عدّل المتجر طلبك ${p.reference}. هذا طلبك الآن:`]),
  },
  store_order_ended: {
    en: (p) => shopperEn(p, `your order ${p.reference} ${ENDED_EN[p.how]}`, [`Your order ${p.reference} ${ENDED_EN[p.how]}.`, ...(p.refund ? [`You paid for it online: ${p.store} will refund what you paid through the same payment.`] : []), "If you did not expect this, reply to this email."]),
    ar: (p) => shopperAr(p, `طلبك ${p.reference} ${ENDED_AR[p.how]}`, [`طلبك ${p.reference} ${ENDED_AR[p.how]}.`, ...(p.refund ? [`دفعت ثمنه عبر الإنترنت: سيردّ ${p.store} ما دفعته عبر نفس وسيلة الدفع.`] : []), "إن لم تكن تتوقع ذلك، ردّ على هذه الرسالة."]),
  },
  store_gateway_stopped: {
    en: (p) => ({ subject: `${p.store}: paying online is off`, paragraphs: [`Hi ${p.name},`, `Your payment gateway refused the keys ${p.store} uses, so shoppers can pay cash only for now. Orders already paid are not affected.`, "Connect the gateway again with keys that work to offer paying online again."], button: { label: "Open payment settings", link: p.link } }),
    ar: (p) => ({ subject: `${p.store}: الدفع عبر الإنترنت متوقف`, paragraphs: [`مرحبًا ${p.name}،`, `رفضت بوابة الدفع المفاتيح التي يستخدمها ${p.store}، لذا يمكن للمتسوقين الدفع نقدًا فقط الآن. الطلبات المدفوعة من قبل لا تتأثر.`, "اربط البوابة من جديد بمفاتيح صالحة ليعود الدفع عبر الإنترنت."], button: { label: "افتح إعدادات الدفع", link: p.link } }),
  },
  store_order_new: {
    en: (p) => ({ subject: `New order ${p.reference} at ${p.store}`, paragraphs: [`Hi ${p.name},`, `${p.shopper} placed order ${p.reference}. It waits for you to approve or decline it.`, ...linesEn(p)], button: { label: "Open the order", link: p.link } }),
    ar: (p) => ({ subject: `طلب جديد ${p.reference} في ${p.store}`, paragraphs: [`مرحبًا ${p.name}،`, `أرسل ${p.shopper} الطلب ${p.reference}. ينتظر أن توافق عليه أو ترفضه.`, ...linesAr(p)], button: { label: "افتح الطلب", link: p.link } }),
  },
  store_sign_in_code: {
    en: (p) => ({ subject: `${p.store}: your sign-in code ${p.code}`, paragraphs: [`Your code to sign in to ${p.store} is ${p.code}. It works for ${String(p.minutes)} minutes, once.`, "If you did not ask for it, ignore this email: nobody can sign in without the code.", `This email was sent for ${p.store} by Orvistra.`] }),
    ar: (p) => ({ subject: `${p.store}: رمز الدخول ${p.code}`, paragraphs: [`رمز دخولك إلى ${p.store} هو ${p.code}. يعمل مرة واحدة لمدة ${String(p.minutes)} دقائق.`, "إن لم تطلبه، تجاهل هذه الرسالة: لا يمكن لأحد الدخول دون الرمز.", `أُرسلت هذه الرسالة نيابةً عن ${p.store} عبر Orvistra.`] }),
  },
} satisfies Pick<Catalog, "store_order_received" | "store_order_approved" | "store_order_shipped" | "store_order_delivered" | "store_order_changed" | "store_order_ended" | "store_order_new" | "store_sign_in_code" | "store_gateway_stopped">;
