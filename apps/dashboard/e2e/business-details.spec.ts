import type { Page } from "@playwright/test";
import { expect, test } from "./test";
import { prepareWorkspace, signUpAndVerify, useArabic } from "./journeys";
import { uniqueEmail } from "./outbox";

/** A small PNG made in the page: the files API reads real image bytes. */
async function picture(page: Page, name: string, colour: string) {
  const data = await page.evaluate((fill) => {
    const canvas = document.createElement("canvas");
    canvas.width = 640;
    canvas.height = 480;
    const context = canvas.getContext("2d")!;
    context.fillStyle = fill;
    context.fillRect(0, 0, 640, 480);
    return canvas.toDataURL("image/png").split(",")[1]!;
  }, colour);
  return { name, mimeType: "image/png", buffer: Buffer.from(data, "base64") };
}

const WORDS = {
  en: {
    section: "Business details", edit: "Edit Business details", empty: /Nothing added yet\. Add a phone/, note: /Your phone, WhatsApp number and email are public once you add them/,
    phone: "Phone", whatsapp: "WhatsApp number", email: "Email", governorate: "Governorate", cairo: "Cairo", area: "Area", maadi: "Maadi", street: "Street and building", landmark: "Landmark", map: "Map link",
    show: "Show the address to shoppers", off: /Off: only the people of this workspace see it/, on: /On: your address is on your store's contact page and footer/, save: "Save", private: "Private", shown: "Shown to shoppers",
    line: "12 Test Street, Beside the test pharmacy, Maadi, Cairo", badPhone: "Enter an Egyptian mobile, or a landline with its area code, like 02 2345 6789.",
    add: "Add pictures", addOne: "Add 1 picture", end: "An end card", onPhone: "Phone number", onPlace: "Where you are", noPlace: "Your business details have no address shown to shoppers.", place: "المعادي، القاهرة", onWhatsapp: "WhatsApp number",
  },
  ar: {
    section: "بيانات النشاط", edit: "عدّل بيانات النشاط", empty: /لسه مفيش حاجة\. ضيف تليفون/, note: /التليفون ورقم الواتساب والإيميل بيبقوا ظاهرين للكل/,
    phone: "التليفون", whatsapp: "رقم الواتساب", email: "الإيميل", governorate: "المحافظة", cairo: "القاهرة", area: "المنطقة", maadi: "المعادي", street: "الشارع والمبنى", landmark: "علامة مميزة", map: "رابط الخريطة",
    show: "اظهر العنوان للمتسوقين", off: /مقفول: الناس اللي في مساحة العمل دي بس/, on: /شغال: عنوانك موجود في صفحة كلمنا/, save: "احفظ", private: "خاص", shown: "ظاهر للمتسوقين",
    line: "12 Test Street، Beside the test pharmacy، المعادي، القاهرة", badPhone: "اكتب رقم موبايل مصري، أو تليفون أرضي بكود المحافظة، زي 02 2345 6789.",
    add: "ضيف صور", addOne: "ضيف صورة واحدة", end: "كارت في الآخر", onPhone: "رقم التليفون", onPlace: "مكانك", noPlace: "بيانات نشاطك مفيهاش عنوان ظاهر للعملاء.", place: "المعادي، القاهرة", onWhatsapp: "رقم الواتساب",
  },
} as const;

test.describe("business details (docs/features/business-details.md)", () => {
  for (const locale of ["en", "ar"] as const) {
    const words = WORDS[locale];
    test(`an owner adds how the business is reached, keeps the address private, then shows it; what can be put on a piece follows (${locale})`, async ({ page }, testInfo) => {
      test.setTimeout(180_000);
      await page.emulateMedia({ reducedMotion: "reduce" });
      if (locale === "ar") await useArabic(page);
      await signUpAndVerify(page, uniqueEmail(testInfo, "owner"), locale === "ar" ? "Test Business 82" : "Test Business 81", locale);
      await prepareWorkspace(page);
      const workspace = page.url().replace(/(\/w\/[0-9a-f-]{36}).*$/, "$1");

      await page.goto(`${workspace}/brief`);
      const section = page.getByRole("region", { name: words.section });
      await expect(section.getByText(words.empty)).toBeVisible();
      await section.getByRole("button", { name: words.edit }).click();
      // The form says what is public before anything is typed, and the address starts private.
      await expect(section.getByText(words.note)).toBeVisible();
      const show = section.getByRole("switch", { name: words.show });
      await expect(show).not.toBeChecked();
      await expect(show).toHaveAccessibleDescription(words.off);

      // A number that is not one is said under its field, and nothing is sent.
      await section.getByLabel(words.phone, { exact: true }).fill("12345");
      await section.getByRole("button", { name: words.save, exact: true }).click();
      await expect(section.getByText(words.badPhone)).toBeVisible();

      await section.getByLabel(words.phone, { exact: true }).fill("0100 123 4567");
      await section.getByLabel(words.whatsapp, { exact: true }).fill("0111 222 3334");
      await section.getByLabel(words.email, { exact: true }).fill("hello@test-shop-1.example");
      await section.getByRole("combobox", { name: words.governorate }).click();
      await page.getByRole("option", { name: words.cairo, exact: true }).click();
      await section.getByRole("combobox", { name: words.area }).click();
      await page.getByRole("option", { name: words.maadi, exact: true }).click();
      await section.getByLabel(words.street).fill("12 Test Street");
      await section.getByLabel(words.landmark).fill("Beside the test pharmacy");
      await section.getByLabel(words.map).fill("https://maps.app.goo.gl/test1");
      await page.screenshot({ path: testInfo.outputPath(`details-form-${locale}-desktop.png`), fullPage: true });
      await section.getByRole("button", { name: words.save, exact: true }).click();

      // Saved: the locked summary, the numbers as they are kept, the address marked private.
      await expect(section.getByText("+20 100 123 4567")).toBeVisible();
      await expect(section.getByText("+20 111 222 3334")).toBeVisible();
      await expect(section.getByText(words.line)).toBeVisible();
      await expect(section.getByText(words.private, { exact: true })).toBeVisible();
      await section.scrollIntoViewIfNeeded();
      await page.screenshot({ path: testInfo.outputPath(`details-summary-${locale}-desktop.png`), fullPage: true });

      // What can be put on a piece: the phone and the WhatsApp number are offered; where the business is, not while it is private.
      const endCard = async (first: boolean) => {
        await page.goto(`${workspace}/team/video`);
        await page.getByRole("button", { name: words.add, exact: true }).click();
        const library = page.getByRole("dialog", { name: words.add });
        if (first) await library.locator('input[type="file"]').setInputFiles(await picture(page, "shop.png", "#0a7f5b"));
        else await library.getByRole("checkbox", { name: "shop.png" }).click();
        await expect(library.getByRole("checkbox", { name: "shop.png" })).toHaveAttribute("aria-checked", "true");
        await library.getByRole("button", { name: words.addOne }).click();
        await page.getByRole("switch", { name: words.end }).click();
      };
      await endCard(true);
      await expect(page.getByRole("checkbox", { name: words.onPhone })).toBeEnabled();
      await expect(page.getByRole("checkbox", { name: words.onPhone })).toHaveAccessibleDescription("+20\u00a0100\u00a0123\u00a04567");
      // The store has no order number of its own: the business's WhatsApp is the one.
      await expect(page.getByRole("checkbox", { name: words.onWhatsapp })).toHaveAccessibleDescription("+20\u00a0111\u00a0222\u00a03334");
      await expect(page.getByRole("checkbox", { name: words.onPlace })).toBeDisabled();
      await expect(page.getByRole("checkbox", { name: words.onPlace })).toHaveAccessibleDescription(words.noPlace);

      // The owner chooses to show the address.
      await page.goto(`${workspace}/brief`);
      await section.getByRole("button", { name: words.edit }).click();
      await section.getByRole("switch", { name: words.show }).click();
      await expect(section.getByRole("switch", { name: words.show })).toHaveAccessibleDescription(words.on);
      // On a phone the form stays within the screen.
      await page.setViewportSize({ width: 390, height: 844 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      await page.screenshot({ path: testInfo.outputPath(`details-form-${locale}-390.png`), fullPage: true });
      await section.getByRole("button", { name: words.save, exact: true }).click();
      await expect(section.getByText(words.shown, { exact: true })).toBeVisible();
      await page.screenshot({ path: testInfo.outputPath(`details-summary-${locale}-390.png`), fullPage: true });
      await page.setViewportSize({ width: 1280, height: 720 });

      // Now where the business is can go on a piece: its area and governorate in a line, never the street,
      // in the language the piece is written in (this workspace's content is Arabic first, whatever the dashboard's language).
      await endCard(false);
      await expect(page.getByRole("checkbox", { name: words.onPlace })).toBeEnabled();
      await expect(page.getByRole("checkbox", { name: words.onPlace })).toHaveAccessibleDescription(words.place);
      await page.screenshot({ path: testInfo.outputPath(`details-put-on-${locale}.png`), fullPage: true });
    });
  }
});
