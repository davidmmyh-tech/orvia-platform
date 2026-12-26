import type { Page, TestInfo } from "@playwright/test";
import { expect, test } from "./test";
import { signUpAndVerify, useArabic } from "./journeys";
import { uniqueEmail } from "./outbox";

/** Asking for a design of the store's own (docs/features/sites/custom-designs.md), in English and Arabic. */

const TEXT = {
  en: {
    website: "Your website",
    address: "Address",
    free: "This address is free.",
    save: "Save",
    open: "Ask for a design",
    title: "A design of your own",
    home: "Home page",
    add: "Add a reference",
    link: "Link",
    like: "What you like about it",
    done: "Done",
    send: "Send the request",
    sent: "Sent",
    says: /We have your request/,
    cancel: "Cancel the request",
    cancelled: "Cancelled",
    earlier: "Earlier requests",
  },
  ar: {
    website: "موقعك",
    address: "العنوان",
    free: "العنوان ده متاح.",
    save: "احفظ",
    open: "اطلب تصميم",
    title: "تصميم خاص بيك",
    home: "الصفحة الرئيسية",
    add: "ضيف مثال",
    link: "اللينك",
    like: "إيه اللي عاجبك فيها",
    done: "تمام",
    send: "ابعت الطلب",
    sent: "اتبعت",
    says: /طلبك وصلنا/,
    cancel: "الغي الطلب",
    cancelled: "اتلغى",
    earlier: "طلبات قبل كده",
  },
} as const;

async function askForADesign(page: Page, info: TestInfo, locale: "en" | "ar", number: number): Promise<void> {
  const t = TEXT[locale];
  await signUpAndVerify(page, uniqueEmail(info, "owner"), `Test Business ${String(number)}`, locale);
  await page.getByRole("link", { name: t.website }).click();
  await page.getByLabel(t.address, { exact: true }).fill(`test-store-${String(number)}`);
  await expect(page.getByText(t.free)).toBeVisible();
  await page.getByRole("button", { name: t.save }).click();
  await page.getByRole("link", { name: t.open }).click();
  await expect(page.getByRole("heading", { name: t.title, level: 1 })).toBeVisible();

  await page.getByLabel(t.home).check();
  await page.getByRole("button", { name: t.add }).click();
  await page.getByLabel(t.link).fill("https://example.com/inspiration");
  await page.getByLabel(t.like).fill(locale === "en" ? "The large pictures." : "الصور الكبيرة.");
  await page.getByRole("button", { name: t.done }).click();
  await page.getByRole("button", { name: t.send }).click();
  await expect(page.getByText(t.says)).toBeVisible();
  await expect(page.getByText(t.sent, { exact: true })).toBeVisible();
  await page.screenshot({ path: info.outputPath(`sent-${locale}.png`), fullPage: true });

  // Before work starts the request can be cancelled; then a new one can be sent.
  await page.getByRole("button", { name: t.cancel }).click();
  await page.getByRole("dialog").getByRole("button", { name: t.cancel }).click();
  await expect(page.getByRole("heading", { name: t.earlier })).toBeVisible();
  await expect(page.getByText(t.cancelled, { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: t.send })).toBeVisible();
}

test("an owner asks for a design with a reference, and cancels it before work starts", async ({ page }, info) => {
  test.setTimeout(90_000);
  await askForADesign(page, info, "en", 101);
});

test("the same in Arabic", async ({ page }, info) => {
  test.setTimeout(90_000);
  await useArabic(page);
  await askForADesign(page, info, "ar", 102);
});
