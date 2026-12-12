import { defineMessages, type KeysOf } from "../messages";

/**
 * Text for the API's error codes (apps/api `error-codes.ts`): `error.<errorCode>`.
 * Arabic copy needs native review before launch.
 */
export const errorMessages = defineMessages("error", {
  en: {
    internal_error: "Something went wrong on our side. Try again in a moment.",
    service_unavailable: "Orvia is briefly unavailable. Try again in a moment.",
    bad_request: "That request didn't work. Check it and try again.",
    validation_failed: "Some fields need a second look.",
    unauthorized: "Sign in to continue.",
    forbidden: "You don't have access to this.",
    not_found: "We couldn't find that.",
    conflict: "This changed while you were working on it. Reload to see the latest version.",
    payload_too_large: "That's too large to upload.",
    rate_limited: "Too many requests. Wait a moment, then try again.",
    csrf_invalid: "Your session needs a refresh. Reload the page and try again.",
    invalid_credentials: "That username and password don't match. Check them and try again.",
    username_taken: "That username is already in use. Pick another.",
    cannot_change_own_account: "You can't change your own role or disable your own account.",
    setup_done: "Setup is already done. Sign in instead.",
    setup_closed: "Setup isn't open on this server. Ask whoever runs it to create the first admin.",
    setup_token_invalid: "That setup token doesn't match. Check it and try again.",
    content_draft_conflict: "Someone saved this page while you were editing. Reload to see their changes, then make yours again.",
    content_no_changes: "That's already live. There's nothing new to publish.",
    content_deploy_not_failed: "Only a failed rebuild can be retried.",
    email_not_verified: "Confirm your email first. We can send the link again.",
    token_invalid: "This link has expired or was already used.",
    sign_in_delayed: "Too many tries. Wait a moment, then sign in again.",
    signup_closed: "New sign-ups are paused for now. Try again later.",
    reauth_required: "Enter your password again to continue.",
    email_taken: "That email now belongs to another account.",
    already_member: "That person is already in this account.",
    owner_cannot_leave: "The owner stays with the account. To end it, delete the account.",
    invite_for_other_user: "This invite is for another email. Sign out, then open the link again.",
    last_workspace: "An account keeps at least one workspace. To remove everything, delete the account.",
    invites_closed: "Invites are paused for now. Try again later.",
    unknown: "Something went wrong. Try again.",
  },
  ar: {
    internal_error: "حدث خطأ من جهتنا. حاول مرة أخرى بعد قليل.",
    service_unavailable: "أورفيا غير متاحة مؤقتًا. حاول مرة أخرى بعد قليل.",
    bad_request: "لم ينجح هذا الطلب. تحقق منه وحاول مرة أخرى.",
    validation_failed: "بعض الحقول تحتاج إلى مراجعة.",
    unauthorized: "سجّل الدخول للمتابعة.",
    forbidden: "ليست لديك صلاحية الوصول إلى هذا.",
    not_found: "لم نعثر على ما تبحث عنه.",
    conflict: "تغيّر هذا أثناء عملك عليه. أعد التحميل لرؤية أحدث نسخة.",
    payload_too_large: "الملف أكبر من المسموح برفعه.",
    rate_limited: "طلبات كثيرة. انتظر قليلًا ثم حاول مرة أخرى.",
    csrf_invalid: "تحتاج جلستك إلى تحديث. أعد تحميل الصفحة وحاول مرة أخرى.",
    invalid_credentials: "اسم المستخدم وكلمة المرور غير متطابقين. تحقق منهما وحاول مرة أخرى.",
    username_taken: "اسم المستخدم هذا مستخدم بالفعل. اختر اسمًا آخر.",
    cannot_change_own_account: "لا يمكنك تغيير دورك أو تعطيل حسابك بنفسك.",
    setup_done: "تم الإعداد بالفعل. سجّل الدخول بدلًا من ذلك.",
    setup_closed: "الإعداد غير متاح على هذا الخادم. اطلب من المسؤول عن تشغيله إنشاء أول مسؤول.",
    setup_token_invalid: "رمز الإعداد غير مطابق. تحقق منه وحاول مرة أخرى.",
    content_draft_conflict: "حفظ شخص آخر هذه الصفحة أثناء تحريرك لها. أعد التحميل لرؤية تغييراته، ثم أجرِ تغييراتك مجددًا.",
    content_no_changes: "هذا منشور بالفعل. لا يوجد جديد للنشر.",
    content_deploy_not_failed: "يمكن إعادة محاولة عمليات البناء الفاشلة فقط.",
    email_not_verified: "أكّد بريدك الإلكتروني أولًا. يمكننا إرسال الرابط مجددًا.",
    token_invalid: "انتهت صلاحية هذا الرابط أو سبق استخدامه.",
    sign_in_delayed: "محاولات كثيرة. انتظر قليلًا ثم سجّل الدخول مجددًا.",
    signup_closed: "التسجيل الجديد متوقف مؤقتًا. حاول لاحقًا.",
    reauth_required: "أدخل كلمة المرور مجددًا للمتابعة.",
    email_taken: "هذا البريد مرتبط الآن بحساب آخر.",
    already_member: "هذا الشخص موجود بالفعل في هذا الحساب.",
    owner_cannot_leave: "يبقى المالك مع الحساب. لإنهائه، احذف الحساب.",
    invite_for_other_user: "هذه الدعوة لبريد آخر. سجّل الخروج، ثم افتح الرابط مجددًا.",
    last_workspace: "يحتفظ الحساب بمساحة عمل واحدة على الأقل. لحذف كل شيء، احذف الحساب.",
    invites_closed: "الدعوات متوقفة مؤقتًا. حاول لاحقًا.",
    unknown: "حدث خطأ. حاول مرة أخرى.",
  },
});

export type ErrorKey = KeysOf<typeof errorMessages>;

/** Message key for an API errorCode, falling back to a generic message for codes the app does not know yet. */
export function errorMessageKey(errorCode: string): ErrorKey {
  const key = `error.${errorCode}`;
  return key in errorMessages.en ? (key as ErrorKey) : "error.unknown";
}
