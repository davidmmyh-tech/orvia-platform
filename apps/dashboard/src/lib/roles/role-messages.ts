import { defineMessages } from "@orvia/i18n";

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
    "designer.summary": "Makes designs for posts and ads, product shots and 3D models of your products, in your brand's look.",
  },
  ar: {
    "strategist.name": "المخطط الاستراتيجي",
    "strategist.summary": "يحوّل هدف الحملة إلى خطة قصيرة: ما الذي يُعدّ، وبأي ترتيب، ومن يعدّه.",
    "copywriter.name": "كاتب المحتوى",
    "copywriter.summary": "يكتب النصوص الطويلة: الصفحات ووصف المنتجات والرسائل والإعلانات، بنبرتك.",
    "social.name": "مدير السوشيال ميديا",
    "social.summary": "يكتب منشوراتك ويخطط لها على القنوات التي تستخدمها. وأنت تقرر ما يُنشر.",
    "designer.name": "المصمم",
    "designer.summary": "يعدّ تصاميم المنشورات والإعلانات وصور المنتجات ونماذجها ثلاثية الأبعاد، بهوية علامتك.",
  },
});
