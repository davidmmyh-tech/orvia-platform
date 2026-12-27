import type { Page, TestInfo } from "@playwright/test";
import { expect, test } from "./test";
import { openUserMenu, prepareWorkspace, signUpAndVerify } from "./journeys";
import { uniqueEmail } from "./outbox";

/** A store's custom pages and their editor, with the real canvas (docs/features/sites/custom-pages.md). */

const STORES_CSS_COLOR = "rgb(31, 31, 31)"; // A store with no colours of its own is near-black on white.
// The library keeps a second, hidden frame for its own work.
const canvasOf = (page: Page) => page.getByRole("region", { name: "Your page" }).frameLocator("iframe.gjs-frame");
const draftSaved = (page: Page, has: string) => page.waitForResponse((response) => response.request().method() === "PUT" && response.url().endsWith("/draft") && (response.request().postDataJSON() as { html: string }).html.includes(has));
const shot = (page: Page, info: TestInfo, name: string) => page.screenshot({ path: info.outputPath(`${name}.png`) });

async function openNewPage(page: Page, info: TestInfo, number: number): Promise<void> {
  await signUpAndVerify(page, uniqueEmail(info, "owner"), `Test Business ${String(number)}`);
  await page.getByRole("link", { name: "Your website" }).click();
  await page.getByLabel("Address", { exact: true }).fill(`test-store-${String(number)}`);
  await expect(page.getByText("This address is free.")).toBeVisible();
  await page.getByRole("checkbox", { name: "Arabic" }).click();
  await page.getByRole("button", { name: "Save" }).click();
  await page.getByRole("link", { name: "Open your pages" }).click();
  await page.getByRole("button", { name: "Add a page" }).click();
  const dialog = page.getByRole("dialog", { name: "Add a page" });
  await dialog.getByLabel("Title").fill("Winter sale");
  await dialog.getByRole("button", { name: "Add and open it" }).click();
  await expect(page.getByRole("heading", { name: "Ready sections" })).toBeVisible({ timeout: 20_000 });
}

test("an owner builds a page from ready sections, writes in it, publishes it and starts the Arabic one from it", async ({ page }, info) => {
  test.setTimeout(120_000);
  // Nothing of the editor may ask another site for anything, or report to its makers.
  const outside: string[] = [];
  page.on("request", (request) => {
    const { protocol, hostname } = new URL(request.url());
    if (protocol.startsWith("http") && hostname !== "localhost") outside.push(request.url());
  });
  const problems: string[] = [];
  page.on("pageerror", (error) => problems.push(error.message));

  await openNewPage(page, info, 91);
  const canvas = canvasOf(page);
  await expect(page.getByText("Start with a section")).toBeVisible();

  // A ready section, in the store's look: its button is the store's main colour.
  let saved = draftSaved(page, "Say what this page offers");
  await page.getByRole("button", { name: "Opening" }).click();
  await expect(canvas.getByRole("heading", { name: "Say what this page offers" })).toBeVisible();
  await expect(canvas.getByRole("link", { name: "See the products" })).toHaveCSS("background-color", STORES_CSS_COLOR);
  const first = await saved;
  expect(first.status()).toBe(200);
  expect(((await first.json()) as { data: { removed: unknown[] } }).data.removed).toEqual([]);
  // The ready section is centred by its look, and the panel says so.
  await expect(page.getByRole("group", { name: "Position" }).getByRole("button", { name: "Centre" })).toHaveAttribute("aria-pressed", "true");
  await shot(page, info, "opening");

  // The person's own words, typed on the page itself.
  saved = draftSaved(page, "Warm for winter");
  await canvas.getByRole("heading", { name: "Say what this page offers" }).dblclick();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.type("Warm for winter");
  await canvas.getByText("Write one or two sentences").click();
  expect((await saved).status()).toBe(200);

  // A choice for what is pressed, from the store's own colours; undone and redone.
  await canvas.getByRole("heading", { name: "Warm for winter" }).click();
  await expect(page.getByRole("heading", { name: "Heading", exact: true })).toBeVisible();
  const size = page.getByRole("group", { name: "Size" });
  await size.getByRole("button", { name: "Small" }).click();
  await expect(canvas.getByRole("heading", { name: "Warm for winter" })).toHaveCSS("font-size", "20px");
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(canvas.getByRole("heading", { name: "Warm for winter" })).not.toHaveCSS("font-size", "20px");
  await page.getByRole("button", { name: "Redo" }).click();
  await expect(canvas.getByRole("heading", { name: "Warm for winter" })).toHaveCSS("font-size", "20px");

  // Products by category, or the newest: chosen here, drawn live by the store.
  await page.getByRole("button", { name: "Add to the page" }).click();
  await page.getByRole("button", { name: "Products with a heading" }).click();
  await canvas.locator("[data-block=products]").click();
  saved = draftSaved(page, 'data-count="8"');
  await page.getByRole("combobox", { name: "How many" }).click();
  await page.getByRole("option", { name: "8", exact: true }).click();
  expect((await saved).status()).toBe(200);
  await expect(canvas.getByText("The newest in the store")).toBeVisible();
  await shot(page, info, "products");

  // The page alone: the panel hidden, then back with what was chosen.
  await page.getByRole("button", { name: "Hide the side panel" }).click();
  await expect(page.getByRole("combobox", { name: "How many" })).toBeHidden();
  await shot(page, info, "panel-hidden");
  await page.getByRole("button", { name: "Show the side panel" }).click();
  await expect(page.getByRole("combobox", { name: "How many" })).toBeVisible();

  // Read again, it is the same page, and what was chosen can be chosen differently.
  await page.reload();
  await expect(canvas.getByRole("heading", { name: "Warm for winter" })).toHaveCSS("font-size", "20px", { timeout: 20_000 });
  await canvas.getByRole("heading", { name: "Warm for winter" }).click();
  await expect(size.getByRole("button", { name: "Small" })).toHaveAttribute("aria-pressed", "true");
  await size.getByRole("button", { name: "Normal" }).click();
  await expect(canvas.getByRole("heading", { name: "Warm for winter" })).not.toHaveCSS("font-size", "20px");

  await shot(page, info, "reloaded");
  // On a phone's width, and in the dark, the editor is still whole.
  await page.setViewportSize({ width: 390, height: 844 });
  await shot(page, info, "narrow");
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.getByRole("button", { name: "Publish" }).click();
  await expect(page.getByText("Public", { exact: true })).toBeVisible();

  // The Arabic page starts from the English one and reads from the right.
  await page.getByRole("tab", { name: "Arabic" }).click();
  await page.getByRole("button", { name: "Start from the English page" }).click();
  await expect(canvas.locator("html")).toHaveAttribute("dir", "rtl", { timeout: 20_000 });
  await expect(canvas.getByRole("heading", { name: "Warm for winter" })).toBeVisible();
  await page.getByRole("button", { name: "As on a phone" }).click();
  await expect.poll(() => canvas.locator("html").evaluate((html) => html.clientWidth)).toBe(390);
  await shot(page, info, "arabic-phone");
  await expect(page.getByText("Edits not published")).toBeVisible();

  expect(problems).toEqual([]);
  expect(outside).toEqual([]);
});

test("a button leads where the person says, and a section moves, is doubled and goes", async ({ page }, info) => {
  test.setTimeout(90_000);
  await openNewPage(page, info, 92);
  const canvas = canvasOf(page);
  await page.getByRole("button", { name: "Closing with a button" }).click();
  await page.getByRole("button", { name: "Add to the page" }).click();
  await page.getByRole("button", { name: "Text", exact: true }).click();
  const sections = canvas.locator("section");
  await expect(sections).toHaveCount(2);

  await canvas.getByRole("link", { name: "See the products" }).click();
  const saved = draftSaved(page, 'href="/about"');
  await page.getByLabel("Words").fill("Read our story");
  await page.getByRole("combobox", { name: "Leads to" }).click();
  await page.getByRole("option", { name: "About" }).click();
  expect((await saved).status()).toBe(200);
  await expect(canvas.getByRole("link", { name: "Read our story" })).toBeVisible();

  // The last section goes first, then twice, then once.
  await sections.nth(1).click({ position: { x: 5, y: 5 } });
  await page.getByRole("button", { name: "Move earlier" }).click();
  await expect(sections.nth(1).getByRole("link", { name: "Read our story" })).toBeVisible();
  await page.getByRole("button", { name: "Duplicate" }).click();
  await expect(sections).toHaveCount(3);
  await page.getByRole("button", { name: "Remove" }).click();
  await expect(sections).toHaveCount(2);
});

test("the Web designer writes the page as a draft, and the old one can be put back", async ({ page }, info) => {
  test.setTimeout(90_000);
  await openNewPage(page, info, 93);
  await prepareWorkspace(page);
  const canvas = canvasOf(page);
  const saved = draftSaved(page, "Say what this page offers");
  await page.getByRole("button", { name: "Opening" }).click();
  expect((await saved).status()).toBe(200);
  await page.getByRole("button", { name: "Add to the page" }).click();
  await page.getByRole("button", { name: "Ask your Web designer" }).click();
  const dialog = page.getByRole("dialog", { name: "Have your Web designer write this page again?" });
  await shot(page, info, "ask");
  // The simulated model says back what it is asked, the note first: a note that is a page is the page it writes.
  await dialog.getByLabel("What should change?").fill("===PAGE en=== <section><h1>Warm gifts</h1><img data-picture=\"1\" alt=\"A lit table\"></section> ===PICTURES===\n1 | wide | A lit table on a winter evening\n===STYLE=== ===END===");
  await dialog.getByRole("button", { name: "Write it" }).click();
  await expect(page.getByText(/Your Web designer wrote this page\. .*Pictures made by your Designer: 1 of 1\. .*Credits used: \d+\./)).toBeVisible({ timeout: 40_000 });
  await expect(canvas.getByRole("heading", { name: "Warm gifts" })).toBeVisible({ timeout: 20_000 });
  // The Designer's picture is on the page, and it loads.
  await expect.poll(() => canvas.getByRole("img", { name: "A lit table" }).evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  // Pointing at it shows our outline and none of the library's own labels.
  await canvas.getByRole("img", { name: "A lit table" }).hover();
  await expect(page.locator(".gjs-badge").filter({ visible: true })).toHaveCount(0);
  await shot(page, info, "written");
  await page.getByRole("button", { name: "Put the old page back" }).click();
  await expect(canvas.getByRole("heading", { name: "Say what this page offers" })).toBeVisible({ timeout: 20_000 });
});

test("in Arabic and in the dark, the pages and the editor read from the right", async ({ page }, info) => {
  test.setTimeout(90_000);
  await openNewPage(page, info, 94);
  // The editor has the whole screen: the user's menu is on the page it came from.
  const editor = page.url();
  await page.getByRole("link", { name: "All pages" }).click();
  await openUserMenu(page);
  await page.getByRole("menuitem", { name: "Language" }).click();
  await page.getByRole("menuitemradio", { name: "العربية" }).click();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await page.addInitScript(() => window.localStorage.setItem("orvistra.theme", "dark"));
  await page.goto(editor);
  await expect(page.getByRole("heading", { name: "أقسام جاهزة" })).toBeVisible({ timeout: 20_000 });
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await page.getByRole("button", { name: "منتجات بعنوان" }).click();
  await expect(page.frameLocator("iframe.gjs-frame").locator("[data-block=products]")).toBeVisible();
  await shot(page, info, "arabic-dark");
  await page.setViewportSize({ width: 390, height: 844 });
  await shot(page, info, "arabic-dark-narrow");
  await page.goto(page.url().replace(/\/pages\/.*$/, "/pages"));
  await expect(page.getByText("Winter sale")).toBeVisible();
  await shot(page, info, "arabic-dark-list-narrow");
  await page.setViewportSize({ width: 1280, height: 720 });
  await shot(page, info, "arabic-dark-list");
});
