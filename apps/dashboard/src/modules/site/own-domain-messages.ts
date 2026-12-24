import { defineMessages } from "@orvistra/i18n";

/** Strings of a store's own domain (`domain.*`, sites/own-domains.md). */
export const ownDomainMessages = defineMessages("domain", {
  en: {
    title: "Your domain",
    intro:
      "Open your store at a domain you own, like www.yourbrand.com. Its Orvistra address keeps working and leads there.",
    loadFailed: "We couldn't read your domain.",
    closed: "Connecting your own domain isn't open yet.",
    notInPlan: "Your plan doesn't include your own domain.",
    "notInPlan.owner":
      "Your plan doesn't include your own domain. Choose one that does to connect it.",
    plans: "See the plans",
    "member.none": "No domain is connected. The account's owner and admins can connect one.",
    "member.only": "The account's owner and admins change the domain.",
    field: "Domain name",
    "field.hint":
      "A domain you already bought. If you type yourbrand.com, your store opens at www.yourbrand.com.",
    connect: "Connect the domain",
    "refused.invalid": "This isn't a domain we can use. Type it like yourbrand.com.",
    "refused.reserved": "This domain belongs to Orvistra. Use a domain you own.",
    "status.unproved": "Waiting for your records",
    "status.connecting": "Connecting",
    "status.live": "Connected",
    "status.stopped": "Not connected",
    "says.unproved":
      "Sign in to the company you bought the domain from, open its DNS settings, and add these two records exactly as they are. We look for them by ourselves.",
    "says.connecting":
      "The domain is yours, we saw it. Visitors don't reach your store by it yet: check the second record. A change can take a few hours to show.",
    "says.securing":
      "Both records are right. We are preparing the domain's security certificate, usually within minutes.",
    "says.live": "Your store opens at this domain. Leave both records in place, or it stops.",
    "says.notInUse":
      "The domain is connected, but your plan no longer includes it, so your store is at its Orvistra address. It comes back by itself on a plan that includes it.",
    "says.stopped":
      "We didn't find the records in {days} days, so we stopped looking. Check them at your domain company, then press Check now to start again.",
    "says.taken":
      "Another store on Orvistra already proved this domain. If it is yours, write to our team.",
    "says.refused":
      "This domain couldn't be connected. Remove it and try another, or write to our team.",
    until: "We keep looking until {date}.",
    checked: "Last looked {date}.",
    "record.proof": "1. Shows the domain is yours",
    "record.route": "2. Sends visitors to your store",
    "record.type": "Type",
    "record.name": "Name",
    "record.value": "Value",
    "record.found": "Found",
    "record.notFound": "Not seen yet",
    copyName: "Copy the {type} record's name",
    copyValue: "Copy the {type} record's value",
    "copy.idle": "Copy",
    "copy.copied": "Copied",
    "copy.failed": "Select it",
    copied: "Copied.",
    copyFailed: "We couldn't copy it. Select the text and copy it yourself.",
    "forward.title": "Send {domain} there too",
    "forward.body":
      "People may type the domain without www. At your domain company, find Forwarding or Redirect, and send {domain} to https://{host} as a permanent (301) redirect.",
    check: "Check now",
    remove: "Remove the domain",
    "remove.title": "Remove {domain}?",
    "remove.description":
      "Your store goes back to its Orvistra address at once, and links to this domain stop working. Nothing in your store changes, and you can connect it again.",
    "remove.confirm": "Remove the domain",
  },
  ar: {
    title: "الدومين بتاعك",
    intro:
      "افتح متجرك على دومين ملكك، زي www.yourbrand.com. عنوانه على أورفيسترا هيفضل شغال ويوصّل للدومين.",
    loadFailed: "ما قدرناش نجيب بيانات الدومين.",
    closed: "ربط الدومين بتاعك لسه مش متاح.",
    notInPlan: "باقتك مش شاملة ربط الدومين بتاعك.",
    "notInPlan.owner": "باقتك مش شاملة ربط الدومين بتاعك. اختار باقة شاملاه عشان تربطه.",
    plans: "شوف الباقات",
    "member.none": "مفيش دومين مربوط. مالك الحساب والمسؤولين يقدروا يربطوا واحد.",
    "member.only": "مالك الحساب والمسؤولين بس اللي يقدروا يغيّروا الدومين.",
    field: "اسم الدومين",
    "field.hint":
      "دومين اشتريته قبل كده. لو كتبت yourbrand.com، متجرك هيفتح على www.yourbrand.com.",
    connect: "اربط الدومين",
    "refused.invalid": "ده مش دومين نقدر نستخدمه. اكتبه زي yourbrand.com.",
    "refused.reserved": "الدومين ده بتاع أورفيسترا. استخدم دومين ملكك.",
    "status.unproved": "مستنيين السجلات",
    "status.connecting": "بنربطه",
    "status.live": "مربوط",
    "status.stopped": "مش مربوط",
    "says.unproved":
      "ادخل على حسابك عند الشركة اللي اشتريت منها الدومين، وافتح إعدادات DNS، وضيف السجلين دول زي ما هم بالظبط. إحنا بندوّر عليهم لوحدنا.",
    "says.connecting":
      "اتأكدنا إن الدومين بتاعك، بس الزوار لسه مش بيوصلوا لمتجرك منه. راجع السجل التاني. التغيير ممكن ياخد كام ساعة لحد ما يظهر.",
    "says.securing": "السجلين مظبوطين. بنجهّز شهادة الأمان للدومين، وده في العادة بياخد دقايق.",
    "says.live": "متجرك بيفتح على الدومين ده. سيب السجلين مكانهم، لو اتشالوا الدومين هيقف.",
    "says.notInUse":
      "الدومين مربوط، بس باقتك ما بقتش شاملاه، فمتجرك دلوقتي على عنوانه في أورفيسترا. هيرجع لوحده لما تبقى على باقة شاملاه.",
    "says.stopped":
      "ما لقيناش السجلات خلال {days} أيام، فوقفنا ندوّر. راجعها عند شركة الدومين، وبعدها دوس «افحص دلوقتي» عشان نبدأ من جديد.",
    "says.taken":
      "فيه متجر تاني على أورفيسترا أثبت إن الدومين ده بتاعه. لو هو بتاعك، ابعت لفريقنا.",
    "says.refused": "الدومين ده ما ينفعش يتربط. شيله وجرّب غيره، أو ابعت لفريقنا.",
    until: "هنفضل ندوّر لحد {date}.",
    checked: "آخر مرة بصّينا: {date}.",
    "record.proof": "1. بيأكد إن الدومين بتاعك",
    "record.route": "2. بيوصّل الزوار لمتجرك",
    "record.type": "النوع",
    "record.name": "الاسم",
    "record.value": "القيمة",
    "record.found": "موجود",
    "record.notFound": "لسه ما ظهرش",
    copyName: "انسخ اسم سجل {type}",
    copyValue: "انسخ قيمة سجل {type}",
    "copy.idle": "انسخ",
    "copy.copied": "اتنسخ",
    "copy.failed": "حدّده",
    copied: "اتنسخ.",
    copyFailed: "ما قدرناش ننسخه. حدّد النص وانسخه بنفسك.",
    "forward.title": "وصّل {domain} هناك كمان",
    "forward.body":
      "ممكن حد يكتب الدومين من غير www. عند شركة الدومين، دوّر على Forwarding أو Redirect، وحوّل {domain} على https://{host} تحويل دائم (301).",
    check: "افحص دلوقتي",
    remove: "شيل الدومين",
    "remove.title": "تشيل {domain}؟",
    "remove.description":
      "متجرك هيرجع لعنوانه على أورفيسترا فورًا، والروابط اللي على الدومين ده هتقف. مفيش حاجة في متجرك هتتغير، وتقدر تربطه تاني.",
    "remove.confirm": "شيل الدومين",
  },
});
