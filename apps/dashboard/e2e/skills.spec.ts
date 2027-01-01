/** The owner's way through the skills page, from the chat (docs/features/skills.md). */
import { expect, test } from "./test";
import { prepareWorkspace, signUpAndVerify, useArabic } from "./journeys";
import { uniqueEmail } from "./outbox";

const WORDS = {
  en: {
    open: "Your skills", title: "Your skills", empty: "No skills yet", add: "Add a skill", name: "Name", text: "The skill", save: "Save skill", missing: "Fill this in.",
    everyone: "Everyone on the team", social: "Social manager", needsRole: "Choose at least one role, or everyone.", forSocial: "For: Social manager", forEveryone: "For: Everyone on the team",
    use: "Use “Short posts”", off: "Off", change: "Change “Short posts”", remove: "Remove “Short posts”", confirm: "Remove skill", changes: /It doesn't change how your team works/,
  },
  ar: {
    open: "مهاراتك", title: "مهاراتك", empty: "لسه مفيش مهارات", add: "ضيف مهارة", name: "الاسم", text: "المهارة", save: "احفظ المهارة", missing: "لازم تملا الخانة دي.",
    everyone: "كل الفريق", social: "مدير السوشيال ميديا", needsRole: "اختار دور واحد على الأقل، أو كل الفريق.", forSocial: "لـ: مدير السوشيال ميديا", forEveryone: "لـ: كل الفريق",
    use: "استخدم «Short posts»", off: "مقفولة", change: "غيّر «Short posts»", remove: "شيل «Short posts»", confirm: "شيل المهارة", changes: /ومش بتغيّر طريقة شغل الفريق/,
  },
} as const;

test.describe("a workspace's own skills (docs/features/skills.md)", () => {
  for (const locale of ["en", "ar"] as const) {
    const words = WORDS[locale];
    test(`an owner opens the skills from the chat, adds one for a role, switches it off, changes it and removes it (${locale})`, async ({ page }, testInfo) => {
      test.setTimeout(180_000);
      await page.emulateMedia({ reducedMotion: "reduce" });
      if (locale === "ar") await useArabic(page);
      await signUpAndVerify(page, uniqueEmail(testInfo, "owner"), locale === "ar" ? "Test Business 92" : "Test Business 91", locale);
      await prepareWorkspace(page);
      const workspace = page.url().replace(/(\/w\/[0-9a-f-]{36}).*$/, "$1");

      // The way in is on the chat page.
      await page.goto(workspace);
      await page.getByRole("link", { name: words.open, exact: true }).click();
      await expect(page).toHaveURL(/\/team\/skills$/);
      await expect(page.getByRole("heading", { name: words.title, exact: true })).toBeVisible();
      await expect(page.getByText(words.empty)).toBeVisible();
      await expect(page.getByText(words.changes)).toBeVisible();

      // Nothing typed: said under each field, and nothing is sent.
      await page.getByRole("button", { name: words.add }).first().click();
      const dialog = page.getByRole("dialog");
      await dialog.getByRole("button", { name: words.save }).click();
      await expect(dialog.getByText(words.missing)).toHaveCount(2);
      await dialog.getByLabel(words.name, { exact: true }).fill("Short posts");
      await dialog.getByLabel(words.text, { exact: true }).fill("Posts are two lines at most, with no emoji.");
      // Not for everyone needs a role.
      await dialog.getByRole("checkbox", { name: words.everyone }).click();
      await dialog.getByRole("button", { name: words.save }).click();
      await expect(dialog.getByText(words.needsRole)).toBeVisible();
      await dialog.getByRole("checkbox", { name: words.social }).click();
      await dialog.getByRole("button", { name: words.save }).click();
      await expect(dialog).toBeHidden();

      const row = page.getByRole("listitem").filter({ hasText: "Short posts" });
      await expect(row.getByText(words.forSocial)).toBeVisible();
      await expect(row.getByText("Posts are two lines at most, with no emoji.")).toBeVisible();

      // Switched off, it is kept and says so; it is still there after a reload.
      await row.getByRole("switch", { name: words.use }).click();
      await expect(row.getByText(words.off, { exact: true })).toBeVisible();
      await page.reload();
      await expect(row.getByText(words.off, { exact: true })).toBeVisible();

      // Changed to everyone: the form opens with its own values.
      await row.getByRole("button", { name: words.change }).click();
      await expect(dialog.getByLabel(words.name, { exact: true })).toHaveValue("Short posts");
      await dialog.getByRole("checkbox", { name: words.everyone }).click();
      await dialog.getByRole("button", { name: words.save }).click();
      await expect(dialog).toBeHidden();
      await expect(row.getByText(words.forEveryone)).toBeVisible();
      await expect(row.getByText(words.off, { exact: true })).toBeVisible();

      await row.getByRole("button", { name: words.remove }).click();
      await page.getByRole("dialog").getByRole("button", { name: words.confirm }).click();
      await expect(page.getByText(words.empty)).toBeVisible();
    });
  }
});
