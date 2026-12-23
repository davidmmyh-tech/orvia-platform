import { expect, type Page, test } from "@playwright/test";
import { EDITOR_ORIGIN, PREVIEW_HOST, previewUrl, SERVER_URL, STORE_1_PREVIEW_TOKEN } from "./env";

const PREVIEW = previewUrl(STORE_1_PREVIEW_TOKEN);
const PHOTO = "00000000-0000-4000-8000-0000000000f2";

/** A page at `origin` that shows the preview in a frame, as the dashboard's editor does. No server is there: the test serves it. */
async function openEditor(page: Page, origin: string, src = PREVIEW) {
  await page.route(`${origin}/**`, (route) => route.fulfill({ contentType: "text/html", body: `<!doctype html><title>Editor</title><iframe id="preview" src="${src}" style="width:1000px;height:600px"></iframe>` }));
  // What the frame says to its parent, kept for the test to read.
  await page.addInitScript(() => {
    (window as unknown as { heard: unknown[] }).heard = [];
    window.addEventListener("message", (event) => (window as unknown as { heard: unknown[] }).heard.push({ origin: event.origin, data: event.data }));
  });
  await page.goto(`${origin}/`);
}
const send = (page: Page, message: object) =>
  page.evaluate(([data, target]) => (document.getElementById("preview") as HTMLIFrameElement).contentWindow!.postMessage(data, target as string), [message, new URL(PREVIEW).origin] as const);
const settings = (change: object) => ({ source: "orvistra-editor", type: "settings", template: "essential", version: 1, settings: change, pictures: {} });

/** The instant preview (docs/features/sites/editor.md): the store's real page in a frame, redrawn in place from what the editor sends. */
test.describe("a preview in the editor's frame", () => {
  test("draws what the editor sends in place: no reload, and the page keeps its scroll", async ({ page }) => {
    await openEditor(page, EDITOR_ORIGIN);
    const frame = page.frameLocator("#preview");
    await expect(frame.getByRole("heading", { level: 1 })).toHaveText("Bags that last");
    // It said it was ready, to the editor's origin, with the page it shows.
    await expect.poll(() => page.evaluate(() => (window as unknown as { heard: unknown[] }).heard)).toContainEqual({ origin: new URL(PREVIEW).origin, data: expect.objectContaining({ source: "orvistra-preview", type: "ready", page: "home", language: "en" }) });

    // A mark on the frame's own window and a scroll position: both are lost if the frame loads again.
    const inner = page.frames().find((frame) => frame.url().startsWith(PREVIEW))!;
    await inner.evaluate(() => {
      (window as unknown as { mark: string }).mark = "same page";
      window.scrollTo(0, 400);
    });

    await send(page, settings({ home: { hero: { title: { en: "Typed just now" } }, closing: { title: { en: "Still here?" } } }, theme: { colors: { main: "#7A1F5C" } } }));
    await expect(frame.getByRole("heading", { level: 1 })).toHaveText("Typed just now");
    await expect(frame.getByRole("heading", { name: "Still here?" })).toBeVisible();
    expect(await frame.getByTestId("store-root").evaluate((el) => getComputedStyle(el).getPropertyValue("--s-main"))).toBe("#7A1F5C");
    // Still scrolled, and what the visitor was reading is where it was: the announcement line above it is not in what was sent, and the page was not moved by its leaving.
    const after = await inner.evaluate(() => ({ mark: (window as unknown as { mark?: string }).mark, y: window.scrollY }));
    expect(after.mark).toBe("same page");
    expect(after.y).toBeGreaterThan(300);

    // Each message is the whole of what is being edited: a setting it leaves out is the template's default again.
    await send(page, settings({ home: { highlights: { show: false } } }));
    await expect(frame.getByRole("heading", { level: 1 })).toHaveText("Test Brand 1");
    await expect(frame.getByRole("heading", { name: "Why choose us" })).toHaveCount(0);
    // A picture the message does not list has no place on the page.
    await send(page, settings({ home: { hero: { picture: PHOTO } } }));
    await expect(frame.locator("img")).toHaveCount(0);
    await send(page, { ...settings({ home: { hero: { picture: PHOTO } } }), pictures: { [PHOTO]: { width: 1200, height: 900 } } });
    await expect(frame.locator("img")).toHaveAttribute("src", `/${STORE_1_PREVIEW_TOKEN}/media/${PHOTO}`);
  });

  test("ignores what it cannot read, and goes to another page when asked", async ({ page }) => {
    await openEditor(page, EDITOR_ORIGIN);
    const frame = page.frameLocator("#preview");
    await expect(frame.getByRole("heading", { level: 1 })).toHaveText("Bags that last");
    // Settings the template's schema refuses, a template it is not, a newer version, and something that is no message.
    await send(page, settings({ theme: { corners: "pointy" }, home: { hero: { title: { en: "Never shown" } } } }));
    await send(page, { ...settings({ home: { hero: { title: { en: "Never shown" } } } }), template: "another" });
    await send(page, { ...settings({ home: { hero: { title: { en: "Never shown" } } } }), version: 99 });
    await send(page, { type: "settings", settings: { home: { hero: { title: { en: "Never shown" } } } } });
    // Markup in a text is text.
    await send(page, settings({ home: { hero: { title: { en: "<img src=x onerror=alert(1)>" } } } }));
    await expect(frame.getByRole("heading", { level: 1 })).toHaveText("<img src=x onerror=alert(1)>");
    await expect(frame.locator("h1 img")).toHaveCount(0);

    await send(page, { source: "orvistra-editor", type: "show", page: "about" });
    await expect(frame.getByRole("heading", { level: 1 })).toHaveText("About us");
    await expect.poll(() => page.evaluate(() => (window as unknown as { heard: { data: { page?: string } }[] }).heard.map((item) => item.data.page))).toEqual(["home", "about"]);
  });

  /** docs/features/sites/templates.md, "Changing template": how a person sees their own store in a template before choosing it. */
  test("draws the store in another template when told, with the store's own name, menu and products, and goes back", async ({ page }) => {
    await openEditor(page, EDITOR_ORIGIN);
    const frame = page.frameLocator("#preview");
    await expect(frame.getByRole("heading", { name: "Why choose us" })).toBeVisible();
    await send(page, { ...settings({ home: { hero: { title: { en: "Seen in another" } } } }), template: "showcase" });
    await expect(frame.getByRole("heading", { level: 1 })).toHaveText("Seen in another");
    await expect(frame.getByRole("heading", { name: "Why choose us" })).toHaveCount(0);
    await expect(frame.getByRole("heading", { name: "Test tote" })).toBeVisible();
    await expect(frame.getByRole("link", { name: "Winter sale" })).toBeVisible();
    // Only what is seen changed: the store's page itself is still in its own template.
    await send(page, settings({ home: { hero: { title: { en: "Back again" } } } }));
    await expect(frame.getByRole("heading", { level: 1 })).toHaveText("Back again");
    await expect(frame.getByRole("heading", { name: "Why choose us" })).toBeVisible();
  });

  test("goes to the other language when the editor asks, and says which it shows", async ({ page }) => {
    await openEditor(page, EDITOR_ORIGIN);
    const frame = page.frameLocator("#preview");
    await expect(frame.getByRole("heading", { level: 1 })).toHaveText("Bags that last");
    await send(page, { source: "orvistra-editor", type: "show", language: "ar" });
    await expect(frame.getByRole("heading", { level: 1 })).toHaveText("حقائب تدوم");
    await expect(frame.locator("html")).toHaveAttribute("dir", "rtl");
    await expect.poll(() => page.evaluate(() => (window as unknown as { heard: unknown[] }).heard)).toContainEqual({ origin: new URL(PREVIEW).origin, data: expect.objectContaining({ source: "orvistra-preview", type: "ready", page: "home", language: "ar" }) });
    // The page stays in that language when the editor then asks for another page; a language the store lacks changes nothing.
    await send(page, { source: "orvistra-editor", type: "show", page: "about" });
    await expect(frame.getByRole("heading", { level: 1 })).toHaveText("إحنا مين");
    await send(page, { source: "orvistra-editor", type: "show", language: "fr" });
    await page.waitForTimeout(300);
    await expect(frame.getByRole("heading", { level: 1 })).toHaveText("إحنا مين");
  });

  test("listens to the editor's origin only, and no other site may frame it", async ({ page, request }) => {
    const response = await request.get(`${SERVER_URL}/${STORE_1_PREVIEW_TOKEN}`, { headers: { host: PREVIEW_HOST } });
    expect(response.headers()["content-security-policy"]).toBe(`frame-ancestors ${EDITOR_ORIGIN}`);

    // Another site cannot show it in a frame at all.
    await openEditor(page, "http://elsewhere.test");
    await expect(page.frameLocator("#preview").getByRole("heading", { level: 1 })).toHaveCount(0);

    // Opened in a tab of its own, a message from the page itself (not the editor's origin) changes nothing.
    await page.goto(PREVIEW);
    await page.evaluate((data) => window.postMessage(data, window.location.origin), settings({ home: { hero: { title: { en: "Never shown" } } } }));
    await page.waitForTimeout(300);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Bags that last");
  });
});
