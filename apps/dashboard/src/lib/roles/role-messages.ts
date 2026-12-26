import { defineMessages } from "@orvistra/i18n";

/**
 * The team's roles, by the id the API answers (`roles.<id>.name`, `roles.<id>.summary`): the one
 * place the dashboard names them. Arabic copy needs native review before launch.
 */
export const roleMessages = defineMessages("roles", {
  en: {
    "chat.name": "Team chat",
    "chat.summary": "Where you talk to your team. It works out what you need, gives ideas and hands each part to the right person on your team. For a campaign, it writes the plan: what to make, in what order, and who makes it.",
    "social.name": "Social manager",
    "social.summary": "Writes and plans your posts for the channels you use. You decide what goes out.",
    "designer.name": "Designer",
    "designer.summary": "Makes every picture: the ones your posts and ads need, and shots of your products from your own photos, in your brand's look.",
    "video.name": "Videographer",
    "video.summary": "Turns your pictures into a short video for your posts and your store.",
    "product.name": "Product designer",
    "product.summary": "Makes a 3D model of a product from your photos of it, when you need one. You ask in its studio, and check a preview before the full model is made.",
    "store.name": "Store manager",
    "store.summary": "Turns what you tell it into a product ready for your store: its name, details, options and what is still missing. You ask from your products page, and you approve before anything changes.",
    "web.name": "Web designer",
    "web.summary": "Drafts your store's site from your brief: what each page says, which sections it shows and how they are laid out. It also writes your store's own pages and a campaign's landing page.",
  },
  ar: {
    "chat.name": "شات الفريق",
    "chat.summary": "المكان اللي بتكلم فيه فريقك. بيفهم إنت محتاج إيه، بيديك أفكار، وبيسلّم كل جزء للشخص الصح في فريقك. ولو حملة، بيكتب خطتها: إيه اللي هيتعمل، وبأنهي ترتيب، ومين هيعمله.",
    "social.name": "مدير السوشيال ميديا",
    "social.summary": "بيكتب منشوراتك وبيخطط لها على القنوات اللي بتستخدمها. وإنت اللي بتقرر إيه يتنشر.",
    "designer.name": "المصمم",
    "designer.summary": "بيعمل كل الصور: اللي منشوراتك وإعلاناتك محتاجاها، وصور منتجاتك من صورك إنت، بشكل علامتك.",
    "video.name": "مصوّر الفيديو",
    "video.summary": "بيحوّل صورك لفيديو قصير لمنشوراتك ومتجرك.",
    "product.name": "مصمم المنتجات",
    "product.summary": "بيعمل نموذج ثلاثي الأبعاد لمنتجك من صورك ليه، لما تحتاجه. بتطلب منه في الاستوديو بتاعه، وبتشوف معاينة قبل ما النموذج الكامل يتعمل.",
    "store.name": "مدير المتجر",
    "store.summary": "بيحوّل اللي بتقوله له لمنتج جاهز لمتجرك: اسمه وتفاصيله وخياراته وإيه اللي لسه ناقص. بتطلب منه من صفحة منتجاتك، وبتوافق قبل ما أي حاجة تتغير.",
    "web.name": "مصمم الموقع",
    "web.summary": "بيكتب مسودة موقع متجرك من ملخص نشاطك: كل صفحة بتقول إيه، وأنهي أقسام تظهر، وتترتب إزاي. وكمان بيكتب صفحات متجرك الخاصة وصفحة الهبوط لأي حملة.",
  },
});
