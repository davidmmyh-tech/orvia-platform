import { expect, test } from "./test";
import { signUpAndVerify, useArabic } from "./journeys";
import { uniqueEmail } from "./outbox";

/**
 * What the owner "types" into the shortcut. The simulated model repeats the message it is given,
 * so a description that is JSON comes back as the model's answer and becomes the draft.
 */
const DESCRIPTION = JSON.stringify({
  business: { offer: "Handmade leather bags", category: "handmade", sellsVia: ["social_pages"], customersIn: "Cairo" },
  products: [{ name: "Classic tote", description: "A large leather tote", difference: "Stitched by hand" }],
  audience: { who: "Gift buyers", why: "A gift that lasts", language: "en" },
  voice: { tones: ["warm", "premium"], emoji: "few" },
});

test.describe("workspace brief (docs/features/workspace-brief.md)", () => {
  test("an owner prepares a new workspace: drafts it from a description, checks each section and saves it", async ({
    page,
  }, testInfo) => {
    await signUpAndVerify(page, uniqueEmail(testInfo, "owner"), "Test Business 50");
    // A workspace that is not prepared says so on its Dashboard.
    await page.getByRole("link", { name: "Dashboard", exact: true }).click();
    await expect(page.getByText(/0 of 4 required sections are done/)).toBeVisible();
    await page.getByRole("link", { name: "Prepare your workspace" }).click();
    await expect(page.getByRole("heading", { name: "Prepare your workspace" })).toBeVisible();
    await expect(page.getByText("A few things first")).toBeVisible();

    await page.getByRole("button", { name: "Tell us about your business" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Your business, in your own words").fill(DESCRIPTION);
    await dialog.getByRole("button", { name: "Draft it" }).click();
    await expect(page.getByText("Your draft is ready to check")).toBeVisible();
    // Nothing is saved by the draft.
    await expect(page.getByRole("status").filter({ hasText: "required sections done" })).toHaveText(
      "0 of 4 required sections done",
    );

    const business = page.getByRole("region", { name: "The business" });
    await business.getByRole("button", { name: "Check the draft" }).click();
    await expect(business.getByLabel("What you sell, in one line")).toHaveValue("Handmade leather bags");
    await business.getByRole("button", { name: "Save" }).click();
    await expect(business.getByText("Done", { exact: true })).toBeVisible();

    const products = page.getByRole("region", { name: "Products or services" });
    await products.getByRole("button", { name: "Check and add Classic tote" }).click();
    await products.getByRole("checkbox", { name: "This is a key product" }).click();
    await products.getByRole("button", { name: "Save" }).click();
    await expect(products.getByRole("button", { name: "Edit Classic tote" })).toBeVisible();
    await expect(products.getByText("Key", { exact: true })).toBeVisible();

    const audience = page.getByRole("region", { name: "Audience" });
    await audience.getByRole("button", { name: "Check the draft" }).click();
    await audience.getByRole("button", { name: "Save" }).click();
    await expect(audience.getByText("Done", { exact: true })).toBeVisible();

    const voice = page.getByRole("region", { name: "Voice" });
    await voice.getByRole("button", { name: "Check the draft" }).click();
    await expect(voice.getByRole("checkbox", { name: "Warm" })).toBeChecked();
    await voice.getByRole("textbox", { name: "Words to use" }).fill("handmade");
    await voice.getByRole("textbox", { name: "Words to use" }).press("Enter");
    await voice.getByRole("button", { name: "Save" }).click();

    await expect(page.getByText("Your workspace is ready")).toBeVisible();
    await expect(page.getByText("Your draft is ready to check")).toBeHidden();

    // An optional section, by hand.
    const channels = page.getByRole("region", { name: "Channels" });
    await channels.getByRole("button", { name: "Edit Channels" }).click();
    await channels.getByRole("button", { name: "Add a channel" }).click();
    await channels.getByRole("combobox", { name: "Channel" }).click();
    await page.getByRole("option", { name: "Instagram" }).click();
    await channels.getByLabel("Link or handle").fill("@testbusiness50");
    await channels.getByRole("button", { name: "Done" }).click();
    await channels.getByRole("button", { name: "Save" }).click();
    await expect(channels.getByText("@testbusiness50")).toBeVisible();

    // It is all there after a reload, and the Dashboard no longer asks.
    await page.reload();
    await expect(page.getByText("4 of 4 required sections done")).toBeVisible();
    await expect(page.getByRole("region", { name: "Voice" }).getByText("handmade")).toBeVisible();
    await page.getByRole("link", { name: "Dashboard", exact: true }).click();
    // The Dashboard greets the person and names the workspace under it.
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByText(/Test Business 50/).first()).toBeVisible();
    await expect(page.getByText("Prepare this workspace")).toBeHidden();
  });

  test("works in Arabic", async ({ page }, testInfo) => {
    await useArabic(page);
    await signUpAndVerify(page, uniqueEmail(testInfo, "owner"), "Test Business 51", "ar");
    await page.getByRole("link", { name: "نشاطك" }).click();
    await expect(page.getByRole("heading", { name: "جهّز مساحة العمل بتاعتك" })).toBeVisible();

    const business = page.getByRole("region", { name: "النشاط" });
    await business.getByRole("button", { name: "عدّل النشاط" }).click();
    await business.getByRole("button", { name: "احفظ" }).click();
    await expect(business.getByLabel("بتبيع إيه، في سطر واحد")).toHaveAttribute("aria-invalid", "true");
    await business.getByLabel("بتبيع إيه، في سطر واحد").fill("حقائب جلدية مصنوعة يدويًا");
    await business.getByRole("combobox", { name: "الفئة" }).click();
    await page.getByRole("option", { name: "الأعمال اليدوية" }).click();
    await business.getByRole("checkbox", { name: "متجر أونلاين" }).click();
    await business.getByLabel("عملاءك فين").fill("القاهرة");
    await business.getByRole("button", { name: "احفظ" }).click();
    await expect(page.getByText("خلص 1 من 4 أقسام مطلوبة")).toBeVisible();
    await expect(business.getByText("حقائب جلدية مصنوعة يدويًا")).toBeVisible();

    const audience = page.getByRole("region", { name: "الجمهور" });
    await audience.getByRole("button", { name: "عدّل الجمهور" }).click();
    await audience.getByRole("combobox", { name: "لغة محتواك" }).click();
    await page.getByRole("option", { name: "العربية", exact: true }).click();
    await expect(audience.getByRole("combobox", { name: "اللهجة العربية" })).toBeVisible();
  });
});
