/**
 * How to reach Orvistra, shown in every page's footer: the email and phone are the same in both languages and the address is written in each, so they are kept
 * here once and the copy holds only the words around it. The phone is dialled in its
 * international form so the link works from any phone.
 */
export const CONTACT = {
  email: "support@orvistra.com",
  phone: { shown: "01035026572", dialled: "+201035026572" },
  /** Where Orvistra is, written in the page's language. */
  address: { en: "3 Hassan Bali, Hadayek Helwan, Cairo, Egypt", ar: "٣ حسن بالي، حدائق حلوان، القاهرة، مصر" },
} as const;
