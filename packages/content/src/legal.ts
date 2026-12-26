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
          en: "Account details: your name, work email address, company name, and your mobile number if you choose to give it.",
          ar: "بيانات الحساب: اسمك، وبريدك الإلكتروني للعمل، واسم شركتك، ورقم هاتفك المحمول إذا اخترت تقديمه.",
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
          en: "Orvistra lets you hire marketing agents, such as social media managers and designers. Agents create drafts and work plans. Nothing is published or sent on your behalf until you approve it.",
          ar: "تتيح لك أورفيسترا توظيف وكلاء تسويق، مثل مديري وسائل التواصل الاجتماعي والمصممين. يُنشئ الوكلاء المسودات وخطط العمل. لا يُنشر أو يُرسل شيء نيابةً عنك قبل موافقتك عليه.",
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
      value: { en: "3 Hassan Bali, Hadayek Helwan, Cairo, Egypt", ar: "٣ حسن بالي، حدائق حلوان، القاهرة، مصر" },
    },
  ],
  note: {
    en: "A contact form will appear here once the Orvistra backend is live.",
    ar: "سيظهر نموذج التواصل هنا عند تشغيل الخلفية الخاصة بأورفيسترا.",
  },
};

/**
 * Orvistra's refund and exchange policy (the page the payment provider's checklist asks for, with an address in Egypt) for what an account pays Orvistra (docs/features/billing/
 * subscriptions-and-payments.md, Refunds): by request, decided by staff, and what a refund ends.
 * How the amount is set and the time limits are not decided yet: bracketed until they are.
 */
export const refund: LegalDocument = {
  title: { en: "Refund and exchange policy", ar: "سياسة الاستبدال والاسترجاع" },
  updated: { en: "Last updated 24 December 2026", ar: "آخر تحديث ٢٤ ديسمبر ٢٠٢٦" },
  intro: {
    en: "This policy covers what you pay Orvistra: your plan, and what you add to it. It says how to get your money back and how to change what you bought. All prices and refunds are in Egyptian pounds (EGP).",
    ar: "تغطي هذه السياسة ما تدفعه لأورفيسترا: خطتك وما تضيفه إليها. وتوضح كيف تسترجع ما دفعته وكيف تستبدل ما اشتريته. جميع الأسعار والمبالغ المستردة بالجنيه المصري.",
  },
  sections: [
    {
      heading: { en: "What you pay for", ar: "ما الذي تدفع مقابله" },
      paragraphs: [
        {
          en: "A plan is paid for one period at a time. Nothing renews by itself and no card is kept: you choose to pay each period. You may also pay for an extra workspace, a workspace's website, extra people, credit packs and a custom design.",
          ar: "تُدفع الخطة عن فترة واحدة في كل مرة. لا يتجدد شيء تلقائيًا ولا نحتفظ ببيانات أي بطاقة: أنت من يختار الدفع عن كل فترة. ويمكنك أيضًا الدفع مقابل مساحة عمل إضافية، أو موقع لمساحة عمل، أو أشخاص إضافيين، أو باقات رصيد، أو تصميم خاص.",
        },
        {
          en: "The free account costs nothing, so there is nothing to refund on it.",
          ar: "الحساب المجاني بلا مقابل، ولذلك لا يوجد ما يُسترد عنه.",
        },
      ],
    },
    {
      heading: { en: "How to ask for a refund", ar: "كيف تطلب الاسترداد" },
      paragraphs: [
        {
          en: "The account's owner asks from the payment itself, on the billing page, and says why. One request can be open for a payment at a time. You can also write to us at support@orvistra.com.",
          ar: "يطلب مالك الحساب الاسترداد من عملية الدفع نفسها في صفحة الفوترة، مع ذكر السبب. ولا يكون لعملية الدفع الواحدة أكثر من طلب مفتوح في الوقت نفسه. ويمكنك كذلك مراسلتنا على support@orvistra.com.",
        },
        {
          en: "We review every request and answer it. [Time limit for asking, and how long a review takes, to be confirmed before launch.]",
          ar: "نراجع كل طلب ونرد عليه. [تُحدَّد مهلة تقديم الطلب ومدة المراجعة قبل الإطلاق.]",
        },
      ],
    },
    {
      heading: { en: "How much is refunded", ar: "قيمة المبلغ المسترد" },
      paragraphs: [
        {
          en: "A refund is never more than what was paid. We look at the payment, the period it covers and how much of it has passed. [How time and use set the amount to be confirmed before launch.]",
          ar: "لا يزيد المبلغ المسترد على ما دُفع. ننظر في عملية الدفع والفترة التي تغطيها وما انقضى منها. [تُحدَّد طريقة احتساب المبلغ بحسب المدة والاستخدام قبل الإطلاق.]",
        },
      ],
    },
    {
      heading: { en: "What a refund ends", ar: "ما الذي ينتهي بالاسترداد" },
      paragraphs: [
        {
          en: "A refund of a period that has started ends the plan at once. A refund of a period paid ahead cancels that period only: the current one runs to its end.",
          ar: "استرداد قيمة فترة بدأت بالفعل ينهي الخطة فورًا. واسترداد قيمة فترة مدفوعة مقدمًا يلغي تلك الفترة فقط، وتستمر الفترة الحالية حتى نهايتها.",
        },
        {
          en: "A refund of an extra workspace or of a workspace's website ends it: the workspace is locked or the store is no longer public. A refund of extra people removes them from what the account allows. A refund of a credit pack covers the credits not spent yet. A custom design can be refunded until it is delivered, and the request is then cancelled.",
          ar: "استرداد قيمة مساحة عمل إضافية أو موقع لمساحة عمل ينهيها: تُقفل مساحة العمل أو يتوقف ظهور المتجر للعامة. واسترداد قيمة الأشخاص الإضافيين يخصمهم من العدد المسموح به للحساب. واسترداد قيمة باقة رصيد يشمل الرصيد غير المستخدم فقط. ويمكن استرداد قيمة التصميم الخاص إلى أن يُسلَّم، ويُلغى الطلب عندئذ.",
        },
        {
          en: "Nothing you made is deleted by a refund: your content stays, and what goes beyond the account's limits can be read but not added to.",
          ar: "لا يُحذف شيء مما أنشأته بسبب الاسترداد: يبقى محتواك، وما يتجاوز حدود الحساب يمكن الاطلاع عليه دون الإضافة إليه.",
        },
      ],
    },
    {
      heading: { en: "Exchange", ar: "الاستبدال" },
      paragraphs: [
        {
          en: "Orvistra is a service used online: nothing is shipped to you, so there is nothing to send back or to exchange by post.",
          ar: "أورفيسترا خدمة تُستخدم عبر الإنترنت: لا يُشحن إليك شيء، ولذلك لا يوجد ما يُعاد أو يُستبدل بالبريد.",
        },
        {
          en: "To exchange your package for another, the account's owner changes it on the billing page, which says when the change starts and what it costs. Once a coming period is paid, its package is fixed until that period starts; to change it before then, ask for a refund of that payment.",
          ar: "لاستبدال باقتك بباقة أخرى، يغيّرها مالك الحساب من صفحة الفوترة، وهي توضح موعد بدء التغيير وتكلفته. وبعد سداد قيمة فترة قادمة تبقى باقتها ثابتة حتى تبدأ تلك الفترة؛ ولتغييرها قبل ذلك اطلب استرداد قيمة تلك الدفعة.",
        },
      ],
    },
    {
      heading: { en: "How the money comes back", ar: "كيف يعود المبلغ" },
      paragraphs: [
        {
          en: "A refund goes back through the payment provider to the way you paid. We never hold your card's details. [How long the provider takes to be confirmed before launch.]",
          ar: "يعود المبلغ عبر مزود خدمة الدفع إلى وسيلة الدفع التي استخدمتها. ونحن لا نحتفظ ببيانات بطاقتك. [تُحدَّد المدة التي يستغرقها مزود الدفع قبل الإطلاق.]",
        },
      ],
    },
    {
      heading: { en: "Purchases from a store", ar: "المشتريات من المتاجر" },
      paragraphs: [
        {
          en: "This policy is not about what you buy from a store built on Orvistra. That purchase is between you and the store: its own returns policy applies, and the store answers for it.",
          ar: "لا تتناول هذه السياسة ما تشتريه من متجر مبني على أورفيسترا. فهذه عملية شراء بينك وبين المتجر: تسري عليها سياسة الاسترجاع الخاصة به، وهو المسؤول عنها.",
        },
      ],
    },
    {
      heading: { en: "Contact", ar: "التواصل" },
      paragraphs: [
        {
          en: "Questions about a payment or a refund: support@orvistra.com, or 3 Hassan Bali, Hadayek Helwan, Cairo, Egypt.",
          ar: "للأسئلة حول عملية دفع أو استرداد: support@orvistra.com، أو ٣ حسن بالي، حدائق حلوان، القاهرة، مصر.",
        },
      ],
    },
  ],
};
