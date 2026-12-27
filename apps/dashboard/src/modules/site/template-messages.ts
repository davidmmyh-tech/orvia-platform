import { defineMessages } from "@orvistra/i18n";

/** Choosing the store's template (`template.*`). Each template's own name and summary are in `@orvistra/templates`. */
export const templateMessages = defineMessages("template", {
  en: {
    title: "Template",
    "card.intro":
      "How your store's pages are laid out. See each template's sample store, and your own store in it, before you change it.",
    "card.open": "See the templates",
    intro:
      "View a template to see its sample store, and your own store in it. Nothing changes until you confirm.",
    "intro.member":
      "View a template to see the store in it. The account's owner and admins change it.",
    back: "Back to your website",
    loading: "Loading the templates…",
    loadFailed: "We couldn't load the templates.",
    notSetUp: "Choose your store's address first. Then you can choose its template.",
    reload: "The templates were updated since this page was opened. Reload it to see them.",
    "reload.action": "Reload",
    list: "Templates",
    current: "In use",
    productTypes: "Made for:",
    use: "Use {name}",
    using: "Your store uses {name}.",
    kept: "Your colours, products, pages and policies stay. The first time you use a template, what you wrote goes along where it has a place for it. After that each template keeps its own texts, so you can always go back.",
    view: "View",
    "view.label": "View {name}",
    "preview.title": "Your store in {name}",
    "preview.which": "What to show",
    "preview.sample": "Sample store",
    "preview.yours": "Your store",
    "preview.sampleTitle": "A sample store in {name}",
    "preview.sampleNote":
      "A sample store in {name}, with sample products and words. Switch to see your own store in it.",
    "preview.only": "A preview: visitors don't see it, and your store stays as it is.",
    "preview.loading": "Loading your store…",
    "preview.failed": "We couldn't open the preview.",
    "confirm.title": "Change your store to {name}?",
    "confirm.public":
      "Your store is public: visitors see the new template at once. You can go back at any time, and find your site as you left it.",
    "confirm.draft":
      "Your store is not public yet, so nobody sees the change but your team. You can go back at any time, and find your site as you left it.",
    done: "Your store uses {name} now.",
    "adapt.text":
      "Your Web designer can write your texts for {name}, reusing your own words from {from} and adding what is missing from your brief. On a public store nothing changes until you approve it. This uses AI credits.",
    "adapt.nothing":
      "You hadn't written anything in {from} yet, so there are no words of yours to bring over. Your store starts with this template's sample texts. To have your team write them from your brief, open the editor and choose “Draft my site”.",
    "adapt.cost":
      "This replaces the texts there now and uses up to {credits} AI credits. No pictures or films are made.",
    "adapt.costUnknown":
      "This replaces the texts there now and uses AI credits. No pictures or films are made.",
    "adapt.action": "Let your team adapt your texts",
    "adapt.started": "Your Web designer is adapting your texts. Follow it in the editor.",
    "adapt.failed": "Your Web designer couldn't start.",
    "adapt.editor": "Open the editor",
  },
  ar: {
    title: "القالب",
    "card.intro":
      "شكل وترتيب صفحات متجرك. شوف المتجر التجريبي لكل قالب، ومتجرك انت فيه، قبل ما تغيّره.",
    "card.open": "شوف القوالب",
    intro:
      "عاين أي قالب عشان تشوف المتجر التجريبي بتاعه، ومتجرك انت فيه. مفيش حاجة هتتغيّر قبل ما تأكّد.",
    "intro.member": "عاين أي قالب عشان تشوف المتجر فيه. صاحب الحساب والمديرين هم اللي بيغيّروه.",
    back: "ارجع لموقعك",
    loading: "بنحمّل القوالب…",
    loadFailed: "معرفناش نحمّل القوالب.",
    notSetUp: "اختار عنوان متجرك الأول، وبعدها تقدر تختار القالب.",
    reload: "القوالب اتحدّثت من ساعة ما الصفحة دي اتفتحت. حمّلها تاني عشان تشوفها.",
    "reload.action": "حمّل تاني",
    list: "القوالب",
    current: "شغال دلوقتي",
    productTypes: "معمول لـ:",
    use: "استخدم قالب {name}",
    using: "متجرك شغال بقالب {name}.",
    kept: "ألوانك ومنتجاتك وصفحاتك وسياساتك هتفضل زي ما هي. أول مرة تستخدم قالب، الكلام اللي كتبته هيتنقل معاك لو ليه مكان فيه. وبعد كده كل قالب بيحتفظ بكلامه، فتقدر ترجع في أي وقت.",
    view: "عاين",
    "view.label": "عاين قالب {name}",
    "preview.title": "متجرك في قالب {name}",
    "preview.which": "تعرض إيه",
    "preview.sample": "متجر تجريبي",
    "preview.yours": "متجرك",
    "preview.sampleTitle": "متجر تجريبي بقالب {name}",
    "preview.sampleNote":
      "متجر تجريبي بقالب {name}، بمنتجات وكلام تجريبي. بدّل عشان تشوف متجرك انت فيه.",
    "preview.only": "دي معاينة بس: الزوار مش شايفينها، ومتجرك فاضل زي ما هو.",
    "preview.loading": "بنحمّل متجرك…",
    "preview.failed": "معرفناش نفتح المعاينة.",
    "confirm.title": "تغيّر متجرك لقالب {name}؟",
    "confirm.public":
      "متجرك منشور: الزوار هيشوفوا القالب الجديد على طول. تقدر ترجع في أي وقت وتلاقي موقعك زي ما سبته.",
    "confirm.draft":
      "متجرك لسه مش منشور، فمحدش هيشوف التغيير غير فريقك. تقدر ترجع في أي وقت وتلاقي موقعك زي ما سبته.",
    done: "متجرك بقى شغال بقالب {name}.",
    "adapt.text":
      "مصمم الموقع يقدر يكتب نصوصك لقالب {name}، وياخد من كلامك اللي كان في قالب {from} ويكمّل الناقص من ملخص نشاطك. لو المتجر منشور، مفيش حاجة هتتغيّر غير لما توافق. ده بيستخدم من رصيد الذكاء الاصطناعي.",
    "adapt.nothing":
      "لسه ما كتبتش حاجة في قالب {from}، فمفيش كلام ليك ننقله. متجرك بادئ بالنصوص الجاهزة بتاعة القالب ده. عشان فريقك يكتبها من ملخص نشاطك، افتح المحرر واختار «اكتب مسودة موقعي».",
    "adapt.cost":
      "ده هيحل مكان النصوص الموجودة دلوقتي وبياخد لحد {credits} من رصيد الذكاء الاصطناعي. مش هيتعمل صور ولا أفلام.",
    "adapt.costUnknown":
      "ده هيحل مكان النصوص الموجودة دلوقتي وبيستخدم من رصيد الذكاء الاصطناعي. مش هيتعمل صور ولا أفلام.",
    "adapt.action": "خلّي فريقك يظبط نصوصك",
    "adapt.started": "مصمم الموقع بيظبط نصوصك دلوقتي. تابعه من المحرر.",
    "adapt.failed": "مصمم الموقع معرفش يبدأ.",
    "adapt.editor": "افتح المحرر",
  },
});
