import type { ContactPage, LegalDocument } from "./types.ts";

/**
 * Draft legal copy. Every [bracketed] value is a fact that must be filled in
 * by the company, and the whole text needs review by counsel before launch.
 * The Arabic is a first draft and needs review by a native-speaking lawyer.
 */

export const privacy: LegalDocument = {
  title: { en: "Privacy policy", ar: "سياسة الخصوصية" },
  updated: { en: "Last updated 10 December 2026", ar: "آخر تحديث ١٠ ديسمبر ٢٠٢٦" },
  intro: {
    en: "This policy explains what personal data Orvistra collects, why we collect it, and what you can do about it.",
    ar: "توضح هذه السياسة البيانات الشخصية التي تجمعها أورفيسترا، وسبب جمعها، وما يمكنك فعله بشأنها.",
  },
  sections: [
    {
      heading: { en: "Who we are", ar: "من نحن" },
      paragraphs: [
        {
          en: "Orvistra is operated by [Legal entity name], [Registered address]. For privacy questions, write to [privacy email].",
          ar: "تُدار أورفيسترا من قِبل [الاسم القانوني للشركة]، [العنوان المسجل]. لأسئلة الخصوصية، راسلنا على [بريد الخصوصية].",
        },
      ],
    },
    {
      heading: { en: "What we collect", ar: "ما الذي نجمعه" },
      paragraphs: [
        {
          en: "Account details: your name, work email address and company name.",
          ar: "بيانات الحساب: اسمك، وبريدك الإلكتروني للعمل، واسم شركتك.",
        },
        {
          en: "Your business brief: the brand, product and goal information you write for your agents.",
          ar: "موجز عملك: معلومات العلامة التجارية والمنتجات والأهداف التي تكتبها لوكلائك.",
        },
        {
          en: "Work and approvals: the drafts your agents produce and the decisions you make on them.",
          ar: "الأعمال والموافقات: المسودات التي يُنتجها وكلاؤك والقرارات التي تتخذها بشأنها.",
        },
        {
          en: "Usage and device data: pages you visit, browser type and approximate location, collected through cookies and similar technologies.",
          ar: "بيانات الاستخدام والجهاز: الصفحات التي تزورها ونوع المتصفح والموقع التقريبي، ونجمعها عبر ملفات تعريف الارتباط وتقنيات مشابهة.",
        },
      ],
    },
    {
      heading: { en: "How we use it", ar: "كيف نستخدمها" },
      paragraphs: [
        {
          en: "We use your data to create and run your account, to run your agents and show you their work, to send service messages, to keep the service secure and improve it, and to meet our legal obligations.",
          ar: "نستخدم بياناتك لإنشاء حسابك وتشغيله، ولتشغيل وكلائك وعرض أعمالهم عليك، ولإرسال رسائل الخدمة، ولحماية الخدمة وتحسينها، ولالتزاماتنا القانونية.",
        },
      ],
    },
    {
      heading: { en: "AI processing", ar: "المعالجة بالذكاء الاصطناعي" },
      paragraphs: [
        {
          en: "To create drafts, your brief and the work in progress are sent to AI model providers: [AI provider name(s)]. They process this data on our behalf under contract. [Confirm before launch: we do not use your business content to train public AI models.]",
          ar: "لإنشاء المسودات، تُرسل موجزك والأعمال الجارية إلى مزودي نماذج الذكاء الاصطناعي: [اسم المزود أو المزودين]. يعالجون هذه البيانات نيابةً عنا بموجب عقد. [يُؤكَّد قبل الإطلاق: لا نستخدم محتوى عملك لتدريب نماذج الذكاء الاصطناعي العامة.]",
        },
      ],
    },
    {
      heading: { en: "Who we share it with", ar: "مع من نشاركها" },
      paragraphs: [
        {
          en: "We share data only with service providers that host, secure or support Orvistra, and when the law requires it. We do not sell personal data.",
          ar: "لا نشارك البيانات إلا مع مزودي الخدمات الذين يستضيفون أورفيسترا أو يؤمّنونها أو يدعمونها، وعندما يقتضي القانون ذلك. ولا نبيع البيانات الشخصية.",
        },
      ],
    },
    {
      heading: { en: "Cookies", ar: "ملفات تعريف الارتباط" },
      paragraphs: [
        {
          en: "We use essential cookies to keep you signed in and [analytics cookies, if any: to be confirmed]. You can control cookies in your browser settings.",
          ar: "نستخدم ملفات تعريف الارتباط الأساسية لإبقائك مسجلًا الدخول، و[ملفات تحليلات، إن وُجدت: يُؤكَّد لاحقًا]. يمكنك التحكم في ملفات تعريف الارتباط من إعدادات متصفحك.",
        },
      ],
    },
    {
      heading: { en: "How long we keep it", ar: "المدة التي نحتفظ بها" },
      paragraphs: [
        {
          en: "We keep account data while your account is active and for [retention period] after it closes, unless the law requires longer.",
          ar: "نحتفظ ببيانات الحساب طالما أن حسابك نشط ولمدة [مدة الاحتفاظ] بعد إغلاقه، ما لم يقتضِ القانون مدة أطول.",
        },
      ],
    },
    {
      heading: { en: "Your rights", ar: "حقوقك" },
      paragraphs: [
        {
          en: "Depending on where you live, you can ask us to access, correct, delete or export your data, and to object to or restrict some processing. Write to [privacy email] and we will respond.",
          ar: "حسب مكان إقامتك، يمكنك أن تطلب الوصول إلى بياناتك أو تصحيحها أو حذفها أو تصديرها، وأن تعترض على بعض أنواع المعالجة أو تقيّدها. راسلنا على [بريد الخصوصية] وسنرد عليك.",
        },
      ],
    },
    {
      heading: { en: "Security", ar: "الأمان" },
      paragraphs: [
        {
          en: "We protect data with encryption in transit and access controls. No system is perfectly secure. If a breach affects your data, we will tell you as the law requires.",
          ar: "نحمي البيانات بالتشفير أثناء النقل وبضوابط الوصول. لا يوجد نظام آمن بشكل مطلق. إذا أثّر خرق أمني على بياناتك، سنخبرك وفقًا لما يقتضيه القانون.",
        },
      ],
    },
    {
      heading: { en: "Children", ar: "الأطفال" },
      paragraphs: [
        {
          en: "Orvistra is for businesses and adults. We do not knowingly collect data from anyone under 18.",
          ar: "أورفيسترا موجهة للشركات والبالغين. لا نجمع عن علم بيانات من أي شخص دون سن ١٨ عامًا.",
        },
      ],
    },
    {
      heading: { en: "Changes to this policy", ar: "التغييرات على هذه السياسة" },
      paragraphs: [
        {
          en: "We will post changes on this page and update the date above. For material changes, we will also tell you by email.",
          ar: "سننشر التغييرات في هذه الصفحة ونحدّث التاريخ أعلاه. وللتغييرات الجوهرية، سنخبرك أيضًا بالبريد الإلكتروني.",
        },
      ],
    },
  ],
};

export const terms: LegalDocument = {
  title: { en: "Terms of service", ar: "شروط الخدمة" },
  updated: { en: "Last updated 10 December 2026", ar: "آخر تحديث ١٠ ديسمبر ٢٠٢٦" },
  intro: {
    en: "These terms apply when you use Orvistra. Please read them before you hire your team.",
    ar: "تنطبق هذه الشروط عند استخدامك لأورفيسترا. يرجى قراءتها قبل أن توظف فريقك.",
  },
  sections: [
    {
      heading: { en: "Agreement", ar: "الاتفاقية" },
      paragraphs: [
        {
          en: "By creating an account or using Orvistra, you agree to these terms. If you use Orvistra for a company, you confirm that you can bind that company to them.",
          ar: "بإنشاء حساب أو استخدام أورفيسترا، فإنك توافق على هذه الشروط. وإذا استخدمت أورفيسترا لصالح شركة، فإنك تؤكد أنك مخوّل بإلزام تلك الشركة بها.",
        },
      ],
    },
    {
      heading: { en: "The service", ar: "الخدمة" },
      paragraphs: [
        {
          en: "Orvistra lets you hire marketing agents, such as strategists, copywriters, designers and analysts. Agents create drafts and work plans. Nothing is published or sent on your behalf until you approve it.",
          ar: "تتيح لك أورفيسترا توظيف وكلاء تسويق، مثل المخططين الاستراتيجيين وكتّاب المحتوى والمصممين والمحللين. يُنشئ الوكلاء المسودات وخطط العمل. لا يُنشر أو يُرسل شيء نيابةً عنك قبل موافقتك عليه.",
        },
      ],
    },
    {
      heading: { en: "Your responsibilities", ar: "مسؤولياتك" },
      paragraphs: [
        {
          en: "You are responsible for the accuracy of the brief you provide, for having the rights to the brand, products and content you share, and for the work you approve.",
          ar: "أنت مسؤول عن دقة الموجز الذي تقدمه، وعن امتلاك الحقوق اللازمة للعلامة التجارية والمنتجات والمحتوى الذي تشاركه، وعن الأعمال التي توافق عليها.",
        },
      ],
    },
    {
      heading: { en: "Approval and results", ar: "الموافقة والنتائج" },
      paragraphs: [
        {
          en: "You review and approve all work before it goes live. Marketing results depend on many factors, and Orvistra does not guarantee sales, rankings or any specific outcome.",
          ar: "تراجع وتوافق على كل عمل قبل نشره. تعتمد نتائج التسويق على عوامل كثيرة، ولا تضمن أورفيسترا المبيعات أو الترتيب أو أي نتيجة محددة.",
        },
      ],
    },
    {
      heading: { en: "Plans and payment", ar: "الخطط والدفع" },
      paragraphs: [
        {
          en: "Paid plans, prices and billing terms are shown at checkout. [Payment terms to be confirmed before launch.]",
          ar: "تظهر الخطط المدفوعة والأسعار وشروط الفوترة عند الدفع. [تُحدَّد شروط الدفع قبل الإطلاق.]",
        },
      ],
    },
    {
      heading: { en: "Acceptable use", ar: "الاستخدام المقبول" },
      paragraphs: [
        {
          en: "Do not use Orvistra to create unlawful, deceptive, defamatory or infringing content, to send spam, or to access or disrupt the service without permission.",
          ar: "لا تستخدم أورفيسترا لإنشاء محتوى غير قانوني أو مضلل أو تشهيري أو منتهك للحقوق، أو لإرسال البريد المزعج، أو للوصول إلى الخدمة أو تعطيلها دون إذن.",
        },
      ],
    },
    {
      heading: { en: "Intellectual property", ar: "الملكية الفكرية" },
      paragraphs: [
        {
          en: "You own the content you provide and the approved work our agents produce for you. Orvistra owns the service, its brand and its software.",
          ar: "تملك المحتوى الذي تقدمه والأعمال المعتمدة التي ينتجها وكلاؤنا لأجلك. تملك أورفيسترا الخدمة وعلامتها التجارية وبرمجياتها.",
        },
      ],
    },
    {
      heading: { en: "Ending your account", ar: "إنهاء حسابك" },
      paragraphs: [
        {
          en: "You can close your account at any time. We may suspend or close accounts that break these terms.",
          ar: "يمكنك إغلاق حسابك في أي وقت. ويجوز لنا تعليق الحسابات أو إغلاقها إذا خالفت هذه الشروط.",
        },
      ],
    },
    {
      heading: { en: "Disclaimers and liability", ar: "إخلاء المسؤولية والمسؤولية" },
      paragraphs: [
        {
          en: "Orvistra is provided as is, to the extent the law allows. Our total liability is limited to [amount, or fees paid in the last 12 months], except where the law does not allow such a limit.",
          ar: "تُقدَّم أورفيسترا كما هي، بالقدر الذي يسمح به القانون. تقتصر مسؤوليتنا الإجمالية على [المبلغ، أو الرسوم المدفوعة خلال آخر ١٢ شهرًا]، إلا حيث لا يسمح القانون بهذا الحد.",
        },
      ],
    },
    {
      heading: { en: "Governing law", ar: "القانون الحاكم" },
      paragraphs: [
        {
          en: "These terms are governed by the laws of [jurisdiction]. The courts of [location] have jurisdiction.",
          ar: "تخضع هذه الشروط لقوانين [الدولة]. وتختص محاكم [المدينة] بالنظر فيها.",
        },
      ],
    },
    {
      heading: { en: "Changes to these terms", ar: "التغييرات على هذه الشروط" },
      paragraphs: [
        {
          en: "We may update these terms. We will give notice of material changes before they take effect.",
          ar: "قد نحدّث هذه الشروط. وسنخطرك بالتغييرات الجوهرية قبل سريانها.",
        },
      ],
    },
    {
      heading: { en: "Contact", ar: "التواصل" },
      paragraphs: [
        {
          en: "Questions about these terms: [contact email].",
          ar: "للأسئلة حول هذه الشروط: [البريد الإلكتروني للتواصل].",
        },
      ],
    },
  ],
};

export const contact: ContactPage = {
  title: { en: "Contact us", ar: "تواصل معنا" },
  subtitle: {
    en: "Questions about Orvistra, your account or your data? Write to us and we will reply within [response time] business days.",
    ar: "لديك سؤال عن أورفيسترا أو حسابك أو بياناتك؟ راسلنا وسنرد خلال [مدة الرد] أيام عمل.",
  },
  channels: [
    {
      label: { en: "General", ar: "عام" },
      value: { en: "[contact email]", ar: "[البريد الإلكتروني للتواصل]" },
    },
    {
      label: { en: "Privacy and data requests", ar: "طلبات الخصوصية والبيانات" },
      value: { en: "[privacy email]", ar: "[بريد الخصوصية]" },
    },
    {
      label: { en: "Address", ar: "العنوان" },
      value: { en: "[Legal entity name], [Registered address]", ar: "[الاسم القانوني للشركة]، [العنوان المسجل]" },
    },
  ],
  note: {
    en: "A contact form will appear here once the Orvistra backend is live.",
    ar: "سيظهر نموذج التواصل هنا عند تشغيل الخلفية الخاصة بأورفيسترا.",
  },
};
