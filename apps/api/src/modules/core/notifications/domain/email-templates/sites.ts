import type { Catalog } from "./types";

/** A workspace's store: what staff did to it (sites/abuse-controls.md). Staff's reason is never in an email. */
export const sitesEmails = {
  store_suspended: {
    en: (p) => ({
      subject: "Your store was suspended",
      paragraphs: [`Hi ${p.name},`, `Our team suspended the store of ${p.workspace} (${p.address}). Visitors can no longer open it, and its preview link has stopped.`, "Nothing was deleted. To ask why, or to ask us to look again, reply to this email."],
    }),
    ar: (p) => ({
      subject: "متجرك اتوقف",
      paragraphs: [`أهلًا ${p.name}،`, `فريقنا وقف متجر ${p.workspace} (${p.address}). الزوار مش هيقدروا يفتحوه، ورابط المعاينة بتاعه وقف.`, "مفيش حاجة اتحذفت. عشان تسأل عن السبب أو تطلب مننا نراجع تاني، رد على الرسالة دي."],
    }),
  },
  store_restored: {
    en: (p) => ({
      subject: "Your store is no longer suspended",
      paragraphs: [`Hi ${p.name},`, `Our team lifted the suspension of the store of ${p.workspace} (${p.address}). It is as it was before: if it was published, visitors can open it again.`],
    }),
    ar: (p) => ({
      subject: "متجرك ما بقاش موقوف",
      paragraphs: [`أهلًا ${p.name}،`, `فريقنا رفع الإيقاف عن متجر ${p.workspace} (${p.address}). رجع زي ما كان: لو كان منشور، الزوار يقدروا يفتحوه تاني.`],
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
      subject: "متجرك محتاج عنوان جديد",
      paragraphs: [
        `أهلًا ${p.name}،`,
        `فريقنا سحب العنوان ${p.address} من متجر ${p.workspace}، عشان ممكن يتلخبط مع اسم بتاع حد تاني.`,
        "متجرك دلوقتي مسودة ومفيش حاجة فيه اتحذفت. اختار عنوان جديد من صفحة موقعك، وبعدها انشره تاني.",
        "لو شايف إن ده غلط، رد على الرسالة دي.",
      ],
    }),
  },
  store_domain_live: {
    en: (p) => ({
      subject: `Your store is now at ${p.domain}`,
      paragraphs: [`Hi ${p.name},`, `The store of ${p.workspace} now opens at ${p.domain}. Its address before leads there, so links you shared keep working.`],
      button: { label: "Open your website page", link: p.link },
    }),
    ar: (p) => ({
      subject: `متجرك دلوقتي على ${p.domain}`,
      paragraphs: [`أهلًا ${p.name}،`, `متجر ${p.workspace} بقى بيفتح على ${p.domain}. عنوانه القديم بيودّي عليه، فالروابط اللي شاركتها هتفضل شغالة.`],
      button: { label: "افتح صفحة موقعك", link: p.link },
    }),
  },
  store_domain_lost: {
    en: (p) => ({
      subject: `${p.domain} no longer leads to your store`,
      paragraphs: [
        `Hi ${p.name},`,
        `${p.domain} stopped leading to the store of ${p.workspace}. The store is open at its Orvistra address meanwhile, and nothing in it changed.`,
        "This usually means a record was changed at your domain company. Your website page shows the records to put back; we keep looking for them for a few days.",
      ],
      button: { label: "See the records", link: p.link },
    }),
    ar: (p) => ({
      subject: `${p.domain} ما بقاش بيودّي على متجرك`,
      paragraphs: [
        `أهلًا ${p.name}،`,
        `${p.domain} بطّل يودّي على متجر ${p.workspace}. المتجر مفتوح على عنوانه في أورفيسترا لحد ما ده يتحل، ومفيش حاجة فيه اتغيّرت.`,
        "ده معناه في الغالب إن فيه سجل اتغيّر عند شركة الدومين. صفحة موقعك فيها السجلات اللي لازم ترجع، وهنفضل ندوّر عليها كام يوم.",
      ],
      button: { label: "شوف السجلات", link: p.link },
    }),
  },
  store_domain_stopped: {
    en: (p) => ({
      subject: `${p.domain} was not connected`,
      paragraphs: [`Hi ${p.name},`, `We could not connect ${p.domain} to the store of ${p.workspace}, so we stopped trying. The store is open at its Orvistra address.`, "Your website page shows what is in the way. Once it is right, try again there."],
      button: { label: "See what is in the way", link: p.link },
    }),
    ar: (p) => ({
      subject: `${p.domain} ما اتربطش`,
      paragraphs: [`أهلًا ${p.name}،`, `ما قدرناش نربط ${p.domain} بمتجر ${p.workspace}، فوقفنا المحاولة. المتجر مفتوح على عنوانه في أورفيسترا.`, "صفحة موقعك فيها اللي معطّل الربط. لما يتصلح، جرّب تاني من هناك."],
      button: { label: "شوف إيه اللي معطّل الربط", link: p.link },
    }),
  },
} satisfies Partial<Catalog>;
