import { defineMessages } from "@orvistra/i18n";

/**
 * What the pages of the main flow say in the same words (`flow.*`): what confirming work costs and
 * does, what of it could not be prepared, and the way on from work that waits for credits, a plan or the brief
 * (plan-and-tasks.md, Notices). Arabic copy needs native review before launch.
 */
export const flowMessages = defineMessages("flow", {
  en: {
    "cost.confirm": "Confirming starts the work and uses credits. You see what each draft used, and nothing is posted or published until you approve it.",
    "cost.plan": "Approving starts the work and uses credits. You see what each draft used, and nothing is posted or published until you approve it. Asking again uses credits too.",
    "cost.ask": "Asking for a plan uses credits. The plan says what it used, and nothing starts until you approve it.",
    "cost.changes": "Asking for changes uses credits, like the first time.",
    "cost.left": "{count} credits left.",
    "cost.none": "No credits left.",
    "dropped.none": "Your team wrote this work, but it could not be prepared, so nothing started. Ask for it again.",
    "dropped.part": "A part of this work could not be prepared, so it is not here. Ask for it again if you want it.",
    "dropped.brief": "The details decided for a task could not be read. It will be made from the task's words alone.",
    "dropped.scene": "A scene of the video could not be prepared, so it is left out.",
    "dropped.picture": "A picture could not be prepared, so it is left out.",
    "dropped.photo": "A photo to work from was not found, so it is left out.",
    "dropped.put_on": "Something to be written on a picture or a video (a name, a price or an offer) did not say which product or discount it is about, so it is left off.",
    "dropped.apart": "A 3D model is made on its own, not with a campaign, so it is not here. Ask for it once you confirm this.",
    "pause.brief.open": "Prepare the workspace",
    "pause.brief.managers": "The account's owner or an admin finishes preparing the workspace.",
  },
  ar: {
    "cost.confirm": "لما تأكّد، الشغل بيبدأ وبيستخدم رصيد. هتشوف كل مسودة استخدمت قد إيه، ومفيش حاجة بتتنشر غير لما توافق عليها.",
    "cost.plan": "لما توافق، الشغل بيبدأ وبيستخدم رصيد. هتشوف كل مسودة استخدمت قد إيه، ومفيش حاجة بتتنشر غير لما توافق عليها. ولو طلبت الخطة تاني ده بيستخدم رصيد برضه.",
    "cost.ask": "طلب الخطة بيستخدم رصيد. الخطة بتقول استخدمت قد إيه، ومفيش حاجة بتبدأ غير لما توافق عليها.",
    "cost.changes": "طلب التعديلات بيستخدم رصيد، زي أول مرة.",
    "cost.left": "فاضل {count} رصيد.",
    "cost.none": "مفيش رصيد فاضل.",
    "dropped.none": "فريقك كتب الشغل ده بس ماقدرناش نجهّزه، فمفيش حاجة بدأت. اطلبه تاني.",
    "dropped.part": "فيه جزء من الشغل ده ماقدرناش نجهّزه، فمش موجود هنا. اطلبه تاني لو عايزه.",
    "dropped.brief": "ماقدرناش نقرا التفاصيل اللي اتقررت لمهمة. هتتعمل من كلام المهمة بس.",
    "dropped.scene": "فيه مشهد في الفيديو ماقدرناش نجهّزه، فاتشال.",
    "dropped.picture": "فيه صورة ماقدرناش نجهّزها، فاتشالت.",
    "dropped.photo": "فيه صورة كان الشغل هيبدأ منها ومالقيناهاش، فاتشالت.",
    "dropped.put_on": "فيه حاجة كانت هتتكتب على صورة أو فيديو (اسم أو سعر أو عرض) ومش باين تبع أنهي منتج أو خصم، فاتشالت.",
    "dropped.apart": "النموذج ثلاثي الأبعاد بيتعمل لوحده، مش مع حملة، فمش موجود هنا. اطلبه بعد ما تأكّد الشغل ده.",
    "pause.brief.open": "جهّز مساحة العمل",
    "pause.brief.managers": "صاحب الحساب أو مدير هو اللي بيكمّل تجهيز مساحة العمل.",
  },
});
