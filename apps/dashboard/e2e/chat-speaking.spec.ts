import { runSql } from "@orvistra/testing/e2e";
import type { Page, TestInfo } from "@playwright/test";
import { API_DIR, E2E_DATABASE_URL, E2E_REDIS_URL } from "./env";
import { prepareWorkspace, setUpStore, signUpAndVerify, useArabic } from "./journeys";
import { uniqueEmail } from "./outbox";
import { expect, test } from "./test";

/**
 * Speaking a message and what a new chat suggests (docs/features/ai-and-chat.md, Speaking and
 * Suggestions). The browser records its own made-up sound; the simulated model hears fixed words.
 */
test.use({ permissions: ["microphone"], launchOptions: { args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] } });

const HEARD = "Make me three posts about the new bags";
const WORDS = {
  en: { chat: "Team chat", message: "Message", start: "Speak your message", finish: "Done speaking", cancel: "Cancel the recording", suggest: "Worth doing now", fact: /^EID20 ends on .*no campaign mentions it\.$/, write: /^Write the message: EID20/, drop: /^Put aside: EID20/ },
  ar: { chat: "شات الفريق", message: "رسالة", start: "قول رسالتك بصوتك", finish: "خلّصت كلام", cancel: "الغي التسجيل", suggest: "حاجات تستاهل تتعمل دلوقتي", fact: /^EID20 بيخلص .*ومفيش حملة بتتكلم عنه\.$/, write: /^اكتب الرسالة: EID20/, drop: /^سيبها دلوقتي: EID20/ },
} as const;
const sql = (statement: string) => runSql({ databaseUrl: E2E_DATABASE_URL, redisUrl: E2E_REDIS_URL, apiDir: API_DIR }, statement);

async function shots(page: Page, info: TestInfo, name: string) {
  await page.screenshot({ path: info.outputPath(`${name}.png`) });
  await page.setViewportSize({ width: 390, height: 800 });
  await page.screenshot({ path: info.outputPath(`${name}-phone.png`) });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.setViewportSize({ width: 1280, height: 900 });
}

for (const locale of ["en", "ar"] as const) {
  const words = WORDS[locale];
  test(`speaks a message into the box, and takes a suggestion (${locale})`, async ({ page }, info) => {
    if (locale === "ar") await useArabic(page);
    await signUpAndVerify(page, uniqueEmail(info, "speaker"), locale === "en" ? "Test Business 211" : "Test Business 212", locale);
    await prepareWorkspace(page);
    await setUpStore(page, `test-store-speaking-${locale}`);
    const workspaceId = /\/w\/([0-9a-f-]{36})/.exec(page.url())![1]!;
    sql(`INSERT INTO discounts (id, store_id, kind, code, name, value_kind, value, target, starts_at, ends_at, created_at, updated_at) SELECT gen_random_uuid(), id, 'code', 'EID20', '{"en":"","ar":""}', 'percent', 20, 'order', now() - interval '3 days', now() + interval '3 days', now(), now() FROM stores WHERE workspace_id = '${workspaceId}';`);
    await page.goto(`/w/${workspaceId}`);

    const box = page.getByRole("textbox", { name: words.message });
    await expect(page.getByRole("heading", { name: words.suggest })).toBeVisible();
    await expect(page.getByText(words.fact)).toBeVisible();
    await shots(page, info, "suggestions");

    // Cancelled: nothing is written.
    await page.getByRole("button", { name: words.start }).click();
    await page.getByRole("button", { name: words.cancel }).click();
    await expect(box).toHaveValue("");

    // Spoken after what is typed; nothing is sent, and it can be changed.
    await box.fill("Hello.");
    await page.getByRole("button", { name: words.start }).click();
    await expect(page.getByRole("button", { name: words.finish })).toBeVisible();
    // The browser's made-up sound beeps: the bars follow it.
    await expect.poll(() => page.getByTestId("voice-level").evaluate((bars) => Math.max(...[...bars.children].map((bar) => Number(/[\d.]+/.exec((bar as HTMLElement).style.transform)![0])))), { timeout: 10_000 }).toBeGreaterThan(0.2);
    await shots(page, info, "recording");
    const sent = page.waitForRequest((request) => request.url().endsWith("/chat/voice"));
    await page.getByRole("button", { name: words.finish }).click();
    // As a WAV, whatever the browser recorded: a header says so, and there is sound after it.
    const body = (await sent).postDataBuffer()!;
    expect(body.includes("WAVEfmt ")).toBe(true);
    expect(body.length).toBeGreaterThan(10_000);
    await expect(box).toHaveValue(`Hello. ${HEARD}`);
    await expect(box).toBeEnabled();
    expect(page.url()).not.toContain("c=");

    // A suggestion writes the message too, and one put aside stays away.
    await page.getByRole("button", { name: words.write }).click();
    await expect(box).toHaveValue(/EID20/);
    await page.getByRole("button", { name: words.drop }).click();
    await page.reload();
    await expect(box).toBeVisible();
    await page.waitForLoadState("networkidle");
    await expect(page.getByText(words.fact)).toHaveCount(0);
  });
}
