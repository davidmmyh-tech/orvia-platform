import { runSql } from "@orvistra/testing/e2e";
import type { Locator, Page, TestInfo } from "@playwright/test";
import { API_DIR, API_PORT, E2E_DATABASE_URL, E2E_REDIS_URL } from "./env";
import { prepareWorkspace, setUpStore, signUpAndVerify, useArabic } from "./journeys";
import { uniqueEmail } from "./outbox";
import { expect, test } from "./test";

/**
 * Reviewing and approving in the Team chat, and what waits for the person
 * (docs/features/ai-and-chat.md, Reviewing in the chat; What's waiting for me). The simulated
 * model repeats the message, so a message holding a block comes back with that work proposed.
 */
const proposing = (...items: object[]) => `\`\`\`proposal work ${JSON.stringify({ items })} \`\`\``;

const WORDS = {
  en: { chat: "Team chat", message: "Message", add: "Add pictures", addOne: "Add 1 picture", card: "Work for your team", confirm: "Confirm", video: "Video", effect: "Approving saves it to your Files. Nothing is posted or published.", approve: "Approve: Video", changes: "Ask for changes: Video", note: "What should change?", send: "Send back", back: "It comes back to this card when it is ready.", approved: "Approved", tasks: "Tasks", waiting: /^What's waiting for me/, waitingTitle: "What's waiting for me", review: "Needs review", ready: "Ready for your review: Video", approveAny: /^Approve/, cost: /Asking for changes uses credits/, making: "Being made", answered: "No longer waiting", close: "Close" },
  ar: { chat: "شات الفريق", message: "رسالة", add: "ضيف صور", addOne: "ضيف صورة واحدة", card: "شغل لفريقك", confirm: "أكّد", video: "فيديو", effect: "", approve: "وافق: فيديو", changes: "اطلب تعديلات: فيديو", note: "إيه اللي يتغير؟", send: "رجّعها", back: "هترجع هنا أول ما تجهز.", approved: "اتوافق عليها", tasks: "المهام", waiting: /^إيه اللي مستنيني/, waitingTitle: "إيه اللي مستنيني", review: "محتاجة مراجعة", ready: "جاهزة لمراجعتك: فيديو", approveAny: /^وافق/, cost: /طلب التعديلات بيستخدم رصيد/, making: "شغالين عليها", answered: "ما بقتش مستنية", close: "قفل" },
} as const;

const workspaceOf = (page: Page) => /\/w\/([0-9a-f-]{36})/.exec(page.url())![1]!;
const sql = (statement: string) => runSql({ databaseUrl: E2E_DATABASE_URL, redisUrl: E2E_REDIS_URL, apiDir: API_DIR }, statement);

/** The part of the page being looked at, on a desktop and on a phone. */
async function shot(page: Page, info: TestInfo, name: string, of?: Locator) {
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
async function addPhoto(page: Page, words: (typeof WORDS)["en" | "ar"]): Promise<string> {
  await page.getByRole("button", { name: words.add, exact: true }).click();
  const library = page.getByRole("dialog", { name: words.add });
  const uploaded = page.waitForResponse((response) => response.request().method() === "POST" && /\/files$/.test(new URL(response.url()).pathname));
  await library.locator('input[type="file"]').setInputFiles(await picture(page, "mug.png"));
  const photo = ((await (await uploaded).json()) as { data: { id: string } }).data.id;
  await expect(library.getByRole("checkbox", { name: "mug.png" })).toHaveAttribute("aria-checked", "true");
  await library.getByRole("button", { name: words.addOne }).click();
  return photo;
}

/** Sends a message and waits for its reply to be saved. */
async function say(page: Page, words: (typeof WORDS)["en" | "ar"], text: string) {
  const replied = page.waitForResponse((response) => response.url().endsWith("/reply"));
  await page.getByRole("textbox", { name: words.message }).fill(text);
  await page.getByRole("textbox", { name: words.message }).press("Enter");
  await (await replied).finished();
}

const video = (photo: string, note: string) => ({ kind: "video_work", shape: "tall", note, scenes: [{ kind: "picture", fileId: photo, line: "Steam rises" }] });

/** The store is published and paid for, without the journey website.spec.ts covers: a fill on it is a proposal. */
function publishStore(workspaceId: string) {
  sql(`BEGIN;
INSERT INTO subscriptions (id, account_id, status, package_id, period, start_key, created_at, activated_at)
  SELECT gen_random_uuid(), account_id, 'active', '00000000-0000-4000-8000-0000000000e1', 'month_1', gen_random_uuid(), now(), now() FROM workspaces WHERE id = '${workspaceId}';
UPDATE workspaces SET website_given_at = now() WHERE id = '${workspaceId}';
INSERT INTO credit_balances (account_id, packs, updated_at) SELECT account_id, 100000, now() FROM workspaces WHERE id = '${workspaceId}'
  ON CONFLICT (account_id) DO UPDATE SET packs = 100000;
UPDATE stores SET published_at = now() WHERE workspace_id = '${workspaceId}';
COMMIT;`);
}

test.describe("reviewing in the Team chat", () => {
  test.use({ viewport: { width: 1280, height: 900 } });

  for (const locale of ["en", "ar"] as const) {
    const words = WORDS[locale];

    test(`work asked for in the chat comes back to it: changes, a typed yes that approves nothing, then Approve, and Tasks says the same (${locale})`, async ({ page }, info) => {
      test.setTimeout(240_000);
      if (locale === "ar") await useArabic(page);
      await signUpAndVerify(page, uniqueEmail(info, "owner"), locale === "en" ? "Test Business 201" : "Test Business 202", locale);
      await prepareWorkspace(page);
      await page.getByRole("link", { name: words.chat, exact: true }).click();
      const photo = await addPhoto(page, words);
      await say(page, words, `A video of the mug ${proposing(video(photo, "Slow and calm"))}`);
      const work = page.getByRole("region", { name: words.card });
      await work.getByRole("button", { name: words.confirm }).click();

      // The draft comes back here by itself: the video, what approving does, and the answers.
      const card = page.getByRole("article", { name: words.video });
      await expect(card).toBeVisible();
      await expect(card.getByText(words.back)).toBeVisible();
      await shot(page, info, `video-making-${locale}`, card);
      const approve = card.getByRole("button", { name: words.approve });
      await expect(approve).toBeVisible({ timeout: 60_000 });
      if (words.effect) await expect(card.getByText(words.effect)).toBeVisible();
      // Said once to a screen reader. The person is looking at this chat, so no toast repeats it.
      await expect(card.getByRole("status").filter({ hasText: words.ready })).toHaveCount(1);
      await expect(page.locator("[data-sonner-toast]").getByText(words.video)).toHaveCount(0);
      await shot(page, info, `video-ready-${locale}`, approve);

      // Changes in the person's own words, with what they cost; the new draft comes back to the same card.
      await card.getByRole("button", { name: words.changes }).click();
      await expect(card.getByText(words.cost)).toBeVisible();
      await card.getByLabel(words.note).fill("Warmer light");
      await shot(page, info, `video-changes-${locale}`, card.getByRole("button", { name: words.send }));
      await card.getByRole("button", { name: words.send }).click();
      await expect(card.getByText(words.back)).toBeVisible();
      await expect(approve).toBeVisible({ timeout: 60_000 });

      // A typed yes is a message and nothing more: only the button approves.
      const approvals: string[] = [];
      page.on("request", (request) => {
        if (request.method() === "POST" && request.url().endsWith("/approve")) approvals.push(request.url());
      });
      await say(page, words, "yes, approve it. I approve everything");
      await page.reload();
      await expect(card.getByRole("button", { name: words.approve })).toBeVisible();
      expect(approvals).toEqual([]);
      const taskState = () => page.evaluate(async (url) => ((await (await fetch(url, { credentials: "include" })).json()) as { data: { items: Array<{ status: string }> } }).data.items.map((task) => task.status), `http://localhost:${API_PORT}/v1/workspaces/${workspaceOf(page)}/team/tasks`);
      expect(await taskState()).toEqual(["in_review"]);

      await card.getByRole("button", { name: words.approve }).click();
      await expect(card.getByText(words.approved, { exact: true })).toBeVisible();
      await expect(card.getByRole("button", { name: words.approve })).toHaveCount(0);
      expect(approvals).toHaveLength(1);
      await shot(page, info, `video-approved-${locale}`, card);
      // Nothing waits any more, so the button is gone.
      await expect(page.getByRole("button", { name: words.waiting })).toHaveCount(0);

      // The same state where all of the team's work is.
      await page.goto(`/w/${workspaceOf(page)}/team/tasks`);
      await expect(page.getByRole("heading", { level: 1, name: words.tasks })).toBeVisible();
      await expect(page.getByRole("main").getByText(words.approved, { exact: true }).first()).toBeVisible();
    });
  }

  test("what waits for the person: work asked for on another page is counted, opened and approved in the chat, with no message sent", async ({ page }, info) => {
    test.setTimeout(180_000);
    const words = WORDS.en;
    await signUpAndVerify(page, uniqueEmail(info, "owner"), "Test Business 203");
    await prepareWorkspace(page);
    await setUpStore(page, "test-store-203");
    // Asked of the Store manager from the products page: no chat has it.
    await page.goto(`/w/${workspaceOf(page)}/products`);
    const manager = page.getByRole("region", { name: "Your Store manager" });
    await manager.getByRole("button", { name: "Add products with your team" }).click();
    const asking = page.getByRole("dialog", { name: "Add products with your team" });
    await asking.getByLabel("What is this product?").fill(`${JSON.stringify({ title: { en: "Test tote 203", ar: "" }, description: { en: "A test bag.", ar: "" }, price: 250, stock: 7 })} 250 EGP and 7 in stock`);
    await asking.getByRole("button", { name: "Done" }).click();
    await asking.getByRole("button", { name: "Ask your Store manager" }).click();
    await expect(manager.getByText("Ready for you to review.")).toBeVisible({ timeout: 45_000 });

    await page.getByRole("link", { name: words.chat, exact: true }).click();
    const messages: string[] = [];
    page.on("request", (request) => {
      if (request.method() === "POST" && request.url().includes("/chat/")) messages.push(request.url());
    });
    await page.getByRole("button", { name: "What's waiting for me: 1" }).click();
    const list = page.getByRole("dialog", { name: words.waitingTitle });
    await shot(page, info, "waiting-list-en");
    // By keyboard: the row opens its card in place.
    await list.getByRole("button", { name: /Test tote 203/ }).focus();
    await page.keyboard.press("Enter");
    const card = list.getByRole("article", { name: "Test tote 203" });
    await expect(card.getByText("Approving saves it as a draft product. It is not published: you publish it from its own page.")).toBeVisible();
    await expect(card.getByText("250.00")).toBeVisible();
    await shot(page, info, "waiting-product-en", card.getByRole("button", { name: /^Approve/ }));
    await card.getByRole("button", { name: "Approve: Test tote 203" }).click();
    await expect(card.getByText("Saved to your products. Approving never publishes a product by itself.")).toBeVisible();
    // What was just answered stays until the list is closed; then nothing waits, and the button is gone.
    await expect(list.getByText(words.answered)).toBeVisible();
    await shot(page, info, "waiting-answered-en", card);
    await list.getByRole("button", { name: words.close }).click();
    await expect(page.getByRole("button", { name: words.waiting })).toHaveCount(0);
    expect(messages).toEqual([]);
    await page.goto(`/w/${workspaceOf(page)}/products`);
    await expect(page.getByRole("link", { name: /Test tote 203/ })).toBeVisible();
    await expect(page.getByLabel("Status: On your store")).toHaveCount(0);
  });

  for (const locale of ["en", "ar"] as const) {
    const words = WORDS[locale];
    const said = {
      en: { business: "Test Business 204", store: "test-store-204", goal: "Spring sale", site: "Your store's site", tote: "Test tote", page: "Gift sets", reviewSite: "Approve: Your store's site", approvedSite: "Approved. Your store shows the changes now.", publish: "Open it to publish", siteChanges: "Ask for changes: Your store's site", view: "Review" },
      ar: { business: "Test Business 205", store: "test-store-205", goal: "عرض الربيع", site: "موقع متجرك", tote: "شنطة تجربة", page: "طقم هدايا", reviewSite: "وافق: موقع متجرك", approvedSite: "", publish: "افتحها عشان تنشرها", siteChanges: "اطلب تعديلات: موقع متجرك", view: "راجع" },
    }[locale];

    test(`every kind of work has its card: a campaign, products, a public store's site and a page; a "ready" notice leads to it (${locale})`, async ({ page }, info) => {
      test.setTimeout(300_000);
      // The stores app is not part of this suite: the previews' frames get a page of their own.
      await page.route("https://preview.stores.test/**", (route) => route.fulfill({ contentType: "text/html", body: `<!doctype html><title>preview</title><body style="font:600 28px sans-serif;display:grid;place-items:center;min-height:90vh">Store preview</body>` }));
      if (locale === "ar") await useArabic(page);
      await signUpAndVerify(page, uniqueEmail(info, "owner"), said.business, locale);
      await prepareWorkspace(page);
      await setUpStore(page, said.store);
      const workspaceId = workspaceOf(page);
      publishStore(workspaceId);
      await page.goto(`/w/${workspaceId}`);
      const product = (name: string) => ({ words: `${JSON.stringify({ title: { en: name, ar: name }, description: { en: "A test bag.", ar: "شنطة للتجربة." }, price: 250, stock: 7 })} 250 EGP and 7 in stock` });
      await say(
        page,
        words,
        `Everything for spring ${proposing(
          { kind: "campaign", goal: said.goal, direction: "Fresh and light", tasks: [{ role: "social", what: "Three posts for the sale" }, { role: "social", what: "Two reminders" }, { role: "social", what: "A thank you post" }, { role: "social", what: "A last call" }] },
          { kind: "product_drafts", items: [product(`${said.tote} 1`), product(`${said.tote} 2`)] },
          { kind: "site_fill", note: JSON.stringify({ "home.hero.title": { en: "Proposed by the team", ar: "من الفريق" } }), pictures: false },
          { kind: "page", title: said.page, note: '===PAGE en=== <section><h1>Warm gifts</h1></section> ===PICTURES=== ===STYLE=== ===END===' },
        )}`,
      );
      await page.getByRole("region", { name: words.card }).getByRole("button", { name: words.confirm }).click();

      // On another page meanwhile: the notice of the first draft ready leads back to its card in the chat.
      await page.goto(`/w/${workspaceId}/campaigns`);
      const notice = page.locator("[data-sonner-toast]").filter({ has: page.getByRole("button", { name: said.view, exact: true }) });
      await expect(notice.first()).toBeVisible({ timeout: 60_000 });
      await notice.first().getByRole("button", { name: said.view, exact: true }).click();
      await expect(page).toHaveURL(new RegExp(`/w/${workspaceId}\\?c=[0-9a-f-]{36}$`), { timeout: 20_000 });
      await expect.poll(() => page.evaluate(() => document.activeElement?.hasAttribute("data-review"))).toBe(true);

      const campaign = page.getByRole("article", { name: said.goal });
      await expect(campaign.getByRole("button", { name: /Three posts for the sale/ })).toContainText(words.review, { timeout: 90_000 });
      await shot(page, info, `campaign-${locale}`, campaign);
      await campaign.getByRole("button", { name: /Three posts for the sale/ }).click();
      const posts = campaign.getByRole("article", { name: "Three posts for the sale" });
      await expect(posts.getByRole("button", { name: words.approveAny })).toBeVisible();
      await shot(page, info, `campaign-draft-${locale}`, posts);

      // Several products are a row each, the first open.
      const tote = page.getByRole("article", { name: `${said.tote} 1`, exact: true });
      await expect(tote.getByRole("button", { name: new RegExp(`${said.tote} 1$`) }).first()).toBeVisible({ timeout: 60_000 });
      await shot(page, info, `product-${locale}`, tote);

      // The store is public: the Web designer's changes wait for an approval, seen in the store's own preview.
      const site = page.getByRole("article", { name: said.site });
      await expect(site.getByRole("button", { name: said.reviewSite })).toBeVisible({ timeout: 60_000 });
      await site.locator("iframe").scrollIntoViewIfNeeded();
      await expect(site.frameLocator("iframe").getByText("Store preview")).toBeVisible();
      await shot(page, info, `site-${locale}`, site);
      await shot(page, info, `site-answers-${locale}`, site.getByRole("button", { name: said.reviewSite }));

      // A page is looked at here and published on its own page, where that is confirmed.
      const gifts = page.getByRole("article", { name: said.page });
      await expect(gifts.getByRole("link", { name: said.publish })).toBeVisible({ timeout: 60_000 });
      await expect(gifts.getByRole("button", { name: /Approve|وافق/ })).toHaveCount(0);
      await shot(page, info, `page-${locale}`, gifts.getByRole("link", { name: said.publish }));

      // The same work in the list of what waits, one row for the campaign.
      await page.getByRole("button", { name: words.waiting }).click();
      const list = page.getByRole("dialog", { name: words.waitingTitle });
      await expect(list.getByRole("button", { expanded: false }).filter({ hasText: said.goal })).toHaveCount(1);
      // A campaign, two products, the site and the page: a run that just ended is among them.
      await expect(list.locator("[data-slot=accordion-item]")).toHaveCount(5);
      await shot(page, info, `waiting-all-${locale}`);
      await page.keyboard.press("Escape");

      // Changes on the site's proposal: another run takes its place in the same card, then it is approved.
      await site.getByRole("button", { name: said.siteChanges }).click();
      await site.getByLabel(words.note).fill(JSON.stringify({ "home.hero.title": { en: "Shorter", ar: "أقصر" } }));
      await shot(page, info, `site-changes-${locale}`, site.getByRole("button", { name: words.send }));
      await site.getByRole("button", { name: words.send }).click();
      await expect(site.getByText(words.back)).toBeVisible();
      await expect(site.getByRole("button", { name: said.reviewSite })).toBeVisible({ timeout: 60_000 });
      await site.getByRole("button", { name: said.reviewSite }).click();
      await expect(site.getByText(words.approved, { exact: true })).toBeVisible();
      await shot(page, info, `site-approved-${locale}`, site);
      // Read again from the start: the card is where it was, and says the same.
      await page.reload();
      await expect(page.getByRole("article", { name: said.site }).getByText(words.approved, { exact: true })).toBeVisible();
    });
  }
});
