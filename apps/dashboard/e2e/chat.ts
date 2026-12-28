import type { Locator, Page, TestInfo } from "@playwright/test";
import { expect } from "./test";

/**
 * What the tests of the Team chat share: writing to it, adding a photo, and the work it proposes.
 * The simulated model repeats the message, so a message holding a block comes back with that work
 * proposed.
 */
export const proposing = (...items: object[]) => `\`\`\`proposal work ${JSON.stringify({ items })} \`\`\``;

/** A short video of the photo, as the Team chat proposes it. `changes`: the id of the draft it is made in place of. */
export const video = (photo: string, note: string, changes?: string) => ({ kind: "video_work", shape: "tall", note, scenes: [{ kind: "picture", fileId: photo, line: "Steam rises" }], ...(changes ? { changes } : {}) });

/** The composer's words, in the test's language. */
export interface ChatWords {
  message: string;
  add: string;
  addOne: string;
}

export const workspaceOf = (page: Page) => /\/w\/([0-9a-f-]{36})/.exec(page.url())![1]!;

/** The part of the page being looked at, on a desktop and on a phone. */
export async function shot(page: Page, info: TestInfo, name: string, of?: Locator) {
  await of?.scrollIntoViewIfNeeded();
  await page.screenshot({ path: info.outputPath(`${name}.png`) });
  await page.setViewportSize({ width: 390, height: 800 });
  await of?.scrollIntoViewIfNeeded();
  await page.screenshot({ path: info.outputPath(`${name}-phone.png`) });
  // Nothing is wider than the phone.
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.setViewportSize({ width: 1280, height: 900 });
}

async function picture(page: Page, name: string) {
  const data = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 640;
    canvas.height = 480;
    const context = canvas.getContext("2d")!;
    context.fillStyle = "#f59e0b";
    context.fillRect(0, 0, 640, 480);
    context.fillStyle = "#ffffff";
    context.fillRect(220, 140, 200, 200);
    return canvas.toDataURL("image/png").split(",")[1]!;
  });
  return { name, mimeType: "image/png", buffer: Buffer.from(data, "base64") };
}

/** Adds a photo to the message being written; answers its id, which a proposal names. */
export async function addPhoto(page: Page, words: ChatWords): Promise<string> {
  await page.getByRole("button", { name: words.add, exact: true }).click();
  const library = page.getByRole("dialog", { name: words.add });
  const uploaded = page.waitForResponse((response) => response.request().method() === "POST" && /\/files$/.test(new URL(response.url()).pathname));
  await library.locator('input[type="file"]').setInputFiles(await picture(page, "mug.png"));
  const photo = ((await (await uploaded).json()) as { data: { id: string } }).data.id;
  await expect(library.getByRole("checkbox", { name: "mug.png" })).toHaveAttribute("aria-checked", "true");
  await library.getByRole("button", { name: words.addOne }).click();
  return photo;
}

/** Words that make a message's reply last a few seconds: the simulated model repeats them, a word every 20 ms. */
export const slowly = (count = 150) => Array.from({ length: count }, (_, at) => `word${at + 1}`).join(" ");

/** Writes a message and sends it: its reply is on its way. */
export async function send(page: Page, words: ChatWords, text: string) {
  await page.getByRole("textbox", { name: words.message }).fill(text);
  await page.getByRole("textbox", { name: words.message }).press("Enter");
}

/** Sends a message and waits for its reply to be saved. */
export async function say(page: Page, words: ChatWords, text: string) {
  const replied = page.waitForResponse((response) => response.url().endsWith("/reply"));
  await send(page, words, text);
  await (await replied).finished();
}
