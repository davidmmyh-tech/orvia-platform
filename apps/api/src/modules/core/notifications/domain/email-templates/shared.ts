import type { AccountSuspensionReason, BillingPeriod, Locale, SubscriptionEndReason } from "@/generated/prisma/enums";
import type { EmailParams } from "./types";

/** Words and formats several templates share. */
export const count = (value: number, locale: Locale) => new Intl.NumberFormat(locale).format(value);

/** What an add-on gave the team, in the reader's language. */
export const ADDED: Record<Locale, (p: EmailParams["add_on_bought"]) => string> = {
  en: (p) =>
    p.feature === "users"
      ? `${count(p.quantity, "en")} more ${p.quantity === 1 ? "person" : "people"}`
      : p.feature === "workspaces"
        ? `${count(p.quantity, "en")} more ${p.quantity === 1 ? "workspace" : "workspaces"}`
        : `${count(p.credits ?? 0, "en")} more AI credits`,
  ar: (p) => (p.feature === "users" ? `${count(p.quantity, "ar")} أشخاص إضافيون` : p.feature === "workspaces" ? `${count(p.quantity, "ar")} مساحات عمل إضافية` : `${count(p.credits ?? 0, "ar")} رصيد ذكاء اصطناعي إضافي`),
};

export const day = (iso: string, locale: Locale) => new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "UTC" }).format(new Date(iso));

/** Why staff paused an account, in the reader's language. */
export const SUSPENSION_REASON: Record<Locale, Record<AccountSuspensionReason, string>> = {
  en: {
    payment_issue: "there's a problem with a payment.",
    terms_violation: "it was used in a way our terms don't allow.",
    security_review: "we're checking its security.",
    other: "our team needs to talk with you.",
  },
  ar: {
    payment_issue: "هناك مشكلة في دفعة.",
    terms_violation: "استُخدم بطريقة لا تسمح بها شروطنا.",
    security_review: "نراجع أمانه.",
    other: "يحتاج فريقنا إلى التحدث معك.",
  },
};

export const PERIOD_NAME: Record<Locale, Record<BillingPeriod, string>> = {
  en: { month_1: "1 month", month_3: "3 months", month_6: "6 months", month_12: "12 months" },
  ar: { month_1: "شهر واحد", month_3: "3 أشهر", month_6: "6 أشهر", month_12: "12 شهرًا" },
};
export const TEST_EN = "TEST: no money was taken. Orvistra isn't taking real payments yet.";
export const TEST_AR = "تجربة: لم يُخصم أي مبلغ. لا تستقبل أورفيسترا مدفوعات حقيقية بعد.";

/** Why a subscription ended, in the reader's language. */
export const END_REASON: Record<Locale, Record<SubscriptionEndReason, string>> = {
  en: {
    payment_failed: "its first payment didn't go through.",
    canceled_by_owner: "it was set to end with its paid period.",
    renewal_failed: "we couldn't take the renewal payment after several tries.",
    renewal_unpaid: "the next period wasn't paid before this one ended.",
    package_ended: "its package is no longer offered.",
    refunded: "a payment for it was refunded.",
    chargeback: "a payment for it was reversed by the card's bank.",
    account_deleted: "the account is being deleted.",
  },
  ar: {
    payment_failed: "لم تتم دفعته الأولى.",
    canceled_by_owner: "ضُبط لينتهي مع نهاية مدته المدفوعة.",
    renewal_failed: "لم نتمكن من تحصيل دفعة التجديد بعد عدة محاولات.",
    renewal_unpaid: "لم تُدفع المدة التالية قبل انتهاء المدة الحالية.",
    package_ended: "لم تعد باقته متاحة.",
    refunded: "استُرد مبلغ دفعة له.",
    chargeback: "ألغى بنك البطاقة دفعة له.",
    account_deleted: "الحساب قيد الحذف.",
  },
};

export const IGNORE_EN = "If this wasn't you, you can ignore this email.";
export const IGNORE_AR = "إذا لم تكن أنت، يمكنك تجاهل هذه الرسالة.";
