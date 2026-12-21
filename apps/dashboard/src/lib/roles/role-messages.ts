import { defineMessages } from "@orvistra/i18n";

/**
 * The team's roles, by the id the API answers (`roles.<id>.name`, `roles.<id>.summary`): the one
 * place the dashboard names them. Arabic copy needs native review before launch.
 */
export const roleMessages = defineMessages("roles", {
  en: {
    "strategist.name": "Strategist",
    "strategist.summary": "Turns a campaign's goal into a short plan: what to make, in what order, and who makes it.",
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
    "strategist.name": "المخطط الاستراتيجي",
    "strategist.summary": "يحوّل هدف الحملة إلى خطة قصيرة: ما الذي يُعدّ، وبأي ترتيب، ومن يعدّه.",
    "copywriter.name": "كاتب المحتوى",
    "copywriter.summary": "يكتب النصوص الطويلة: الصفحات ووصف المنتجات والرسائل والإعلانات، بنبرتك.",
    "social.name": "مدير السوشيال ميديا",
    "social.summary": "يكتب منشوراتك ويخطط لها على القنوات التي تستخدمها. وأنت تقرر ما يُنشر.",
    "designer.name": "المصمم",
    "designer.summary": "يعدّ الصور التي تحتاجها منشوراتك وإعلاناتك، بهوية علامتك.",
    "product.name": "مصمم المنتجات",
    "product.summary": "يعدّ صور المنتجات ونماذجها ثلاثية الأبعاد، من صورك أو من وصف تكتبه. تطلب منه هنا، لا عبر حملة.",
    "store.name": "مدير المتجر",
    "store.summary": "يحوّل ما تخبره به إلى منتج جاهز لمتجرك: اسمه وتفاصيله وخياراته وما ينقصه. تطلب منه من صفحة منتجاتك، وتوافق قبل أن يتغير أي شيء.",
    "web.name": "مصمم الموقع",
    "web.summary": "يكتب مسودة موقع متجرك من ملخص نشاطك: ما تقوله كل صفحة، وأي الأقسام تظهر، وكيف تُرتَّب. ويكتب أيضًا صفحات متجرك الخاصة وصفحة الهبوط لكل حملة.",
  },
});
