import type { LandingContent } from "./types.ts";

/**
 * Landing copy, taken from design/Main.dc.html (the design's English and Arabic
 * strings). It seeds the CMS (`content:seed`), and the landing build uses it when
 * CMS_API_URL is not set. Arabic needs native review before launch.
 *
 * Voice (from the brand): calm, clear, in control. Short sentences, no hype.
 * Say "your team" and "you approve", never "AI-generated".
 */
export const landingContent: LandingContent = {
  siteName: { en: "Orvistra", ar: "أورفيسترا" },
  nav: [
    { label: { en: "How it works", ar: "كيف يعمل" }, href: "#how" },
    { label: { en: "The team", ar: "الفريق" }, href: "#team" },
    { label: { en: "Pricing", ar: "الأسعار" }, href: "#pricing" },
  ],
  cta: { en: "Build your team", ar: "ابنِ فريقك" },
  signIn: { en: "Sign in", ar: "تسجيل الدخول" },
  languageSwitch: { en: "عربي", ar: "English" },
  themeSwitch: {
    toDark: { en: "Switch to dark mode", ar: "التبديل إلى الوضع الداكن" },
    toLight: { en: "Switch to light mode", ar: "التبديل إلى الوضع الفاتح" },
  },
  hero: {
    eyebrow: { en: "Your AI marketing team", ar: "فريق التسويق الذكي الخاص بك" },
    headline: {
      en: "Hire your marketing team in minutes.",
      ar: "وظّف فريق التسويق الخاص بك في دقائق.",
    },
    subheadline: {
      en: "Pick the specialists you need. They plan, write, design and launch your campaigns together, and nothing goes live until you approve it.",
      ar: "اختر المتخصصين الذين تحتاجهم. يخططون ويكتبون ويصممون ويطلقون حملاتك معًا، ولا يُنشر شيء قبل موافقتك.",
    },
    primaryCta: { label: { en: "Build your team", ar: "ابنِ فريقك" }, href: "#start" },
    secondaryCta: { label: { en: "Meet the team", ar: "تعرّف على الفريق" }, href: "#team" },
    room: {
      title: { en: "Team room · Winter launch", ar: "غرفة الفريق · إطلاق الشتاء" },
      live: { en: "Working now", ar: "يعمل الآن" },
      tasks: [
        {
          agent: "strategist",
          task: { en: "Planned 4 tasks", ar: "خطّط ٤ مهام" },
          status: { en: "Done", ar: "تم" },
          tone: "done",
        },
        {
          agent: "copywriter",
          task: { en: "Writing 3 headlines", ar: "يكتب ٣ عناوين" },
          status: { en: "Working", ar: "يعمل" },
          tone: "working",
        },
        {
          agent: "designer",
          task: { en: "Waiting on copy", ar: "بانتظار النص" },
          status: { en: "Queued", ar: "في الانتظار" },
          tone: "queued",
        },
      ],
      approval: {
        from: { en: "Copywriter sent you a draft", ar: "أرسل لك كاتب المحتوى مسودة" },
        draft: {
          en: "Gifts made slowly, for people you love",
          ar: "هدايا مصنوعة بتأنٍّ لمن تحب",
        },
        approve: { en: "Approve", ar: "موافقة" },
        requestChanges: { en: "Request changes", ar: "اطلب تعديلات" },
      },
    },
  },
  how: {
    title: {
      en: "Work with your team the way you would with people.",
      ar: "اعمل مع فريقك كما تعمل مع أي فريق حقيقي.",
    },
    steps: [
      {
        title: { en: "Brief them once", ar: "أعطهم الموجز مرة واحدة" },
        body: {
          en: "Share your brand, products and goals. Every agent works from the same brief.",
          ar: "شارك علامتك التجارية ومنتجاتك وأهدافك. يعمل كل وكيل من الموجز نفسه.",
        },
      },
      {
        title: { en: "Hire the roles you need", ar: "وظّف الأدوار التي تحتاجها" },
        body: {
          en: "Start with a copywriter. Add a designer or a social manager when you need them.",
          ar: "ابدأ بكاتب محتوى، وأضف مصممًا أو مدير سوشيال ميديا عندما تحتاجهما.",
        },
      },
      {
        title: { en: "Approve and launch", ar: "وافق وأطلق" },
        body: {
          en: "Your team sends work to your inbox. Approve it, or send it back with a note.",
          ar: "يرسل فريقك العمل إلى صندوقك. وافق عليه أو أعده مع ملاحظة.",
        },
      },
    ],
  },
  team: {
    title: { en: "Meet the team", ar: "تعرّف على الفريق" },
    subtitle: {
      en: "Hire one role or the whole team. Hiring costs nothing: every plan includes them all.",
      ar: "وظّف دورًا واحدًا أو الفريق كاملًا. التوظيف بلا تكلفة: كل باقة تشملهم جميعًا.",
    },
    agents: [
      {
        id: "strategist",
        name: { en: "Strategist", ar: "المخطط الاستراتيجي" },
        summary: {
          en: "Turns a campaign's goal into a plan and assigns the work.",
          ar: "يحوّل هدف الحملة إلى خطة ويوزّع المهام.",
        },
      },
      {
        id: "copywriter",
        name: { en: "Copywriter", ar: "كاتب المحتوى" },
        summary: {
          en: "Pages, product copy, emails and ads in your voice.",
          ar: "صفحات ووصف منتجات ورسائل بريد وإعلانات بأسلوبك.",
        },
      },
      {
        id: "social",
        name: { en: "Social manager", ar: "مدير السوشيال ميديا" },
        summary: {
          en: "Writes and plans your posts. You decide what goes out.",
          ar: "يكتب منشوراتك ويخطط لها. وأنت تقرر ما يُنشر.",
        },
      },
      {
        id: "designer",
        name: { en: "Designer", ar: "المصمم" },
        summary: {
          en: "Designs for posts and ads, and product shots, on brand.",
          ar: "تصاميم للمنشورات والإعلانات وصور للمنتجات، بهوية علامتك.",
        },
      },
      {
        id: "analyst",
        name: { en: "Analysis, in the chat", ar: "التحليل، في المحادثة" },
        summary: {
          en: "Not a role you hire. Ask your team in a campaign's chat; it answers from your brief.",
          ar: "ليس دورًا توظّفه. اسأل فريقك في محادثة الحملة، ويجيب من موجزك.",
        },
      },
    ],
  },
  closing: {
    title: {
      en: "Your team is ready when you are.",
      ar: "فريقك جاهز متى كنت جاهزًا.",
    },
    subtitle: {
      en: "Brief them today. Review their first work in your inbox.",
      ar: "أعطهم الموجز اليوم، وراجع أول أعمالهم في صندوقك.",
    },
    cta: { label: { en: "Build your team", ar: "ابنِ فريقك" }, href: "#start" },
  },
  footer: {
    copyright: { en: "© 2026 Orvistra", ar: "© 2026 Orvistra" },
    links: [
      { label: { en: "Privacy", ar: "الخصوصية" }, href: "/privacy" },
      { label: { en: "Terms", ar: "الشروط" }, href: "/terms" },
      { label: { en: "Contact", ar: "تواصل معنا" }, href: "/contact" },
    ],
  },
};
