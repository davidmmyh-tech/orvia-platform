import { defineMessages } from "@orvistra/i18n";

/**
 * The team's roles, by the id the API answers (`roles.<id>.name`, `roles.<id>.summary`): the one
 * place the dashboard names them. Arabic copy needs native review before launch.
 */
export const roleMessages = defineMessages("roles", {
  en: {
    "lead.name": "Team lead",
    "lead.summary": "Takes what you ask for and hands it to the right person on your team. For a campaign, writes the plan: what to make, in what order, and who makes it.",
    "copywriter.name": "Copywriter",
    "copywriter.summary": "Writes the long copy: pages, product descriptions, emails and ads, in your voice.",
    "social.name": "Social manager",
    "social.summary": "Writes and plans your posts for the channels you use. You decide what goes out.",
    "designer.name": "Designer",
    "designer.summary": "Makes the pictures your posts and ads need, in your brand's look.",
    "product.name": "Product designer",
    "product.summary": "Makes product shots and 3D models of your products, from your photos or a description. You ask here, not through a campaign.",
    "store.name": "Store manager",
    "store.summary": "Turns what you tell it into a product ready for your store: its name, details, options and what is still missing. You ask from your products page, and you approve before anything changes.",
    "web.name": "Web designer",
    "web.summary": "Drafts your store's site from your brief: what each page says, which sections it shows and how they are laid out. It also writes your store's own pages and a campaign's landing page.",
  },
  ar: {
    "lead.name": "قائد الفريق",
    "lead.summary": "بياخد طلبك ويسلّمه للشخص الصح في فريقك. ولو حملة، بيكتب خطتها: إيه اللي هيتعمل، وبأنهي ترتيب، ومين هيعمله.",
    "copywriter.name": "كاتب المحتوى",
    "copywriter.summary": "بيكتب النصوص الطويلة: الصفحات ووصف المنتجات والإيميلات والإعلانات، بنبرتك.",
    "social.name": "مدير السوشيال ميديا",
    "social.summary": "بيكتب منشوراتك وبيخطط لها على القنوات اللي بتستخدمها. وإنت اللي بتقرر إيه يتنشر.",
    "designer.name": "المصمم",
    "designer.summary": "بيعمل الصور اللي منشوراتك وإعلاناتك محتاجاها، بشكل علامتك.",
    "product.name": "مصمم المنتجات",
    "product.summary": "بيعمل صور لمنتجاتك ونماذج ثلاثية الأبعاد ليها، من صورك أو من وصف بتكتبه. بتطلب منه هنا، مش من حملة.",
    "store.name": "مدير المتجر",
    "store.summary": "بيحوّل اللي بتقوله له لمنتج جاهز لمتجرك: اسمه وتفاصيله وخياراته وإيه اللي لسه ناقص. بتطلب منه من صفحة منتجاتك، وبتوافق قبل ما أي حاجة تتغير.",
    "web.name": "مصمم الموقع",
    "web.summary": "بيكتب مسودة موقع متجرك من ملخص نشاطك: كل صفحة بتقول إيه، وأنهي أقسام تظهر، وتترتب إزاي. وكمان بيكتب صفحات متجرك الخاصة وصفحة الهبوط لأي حملة.",
  },
});
