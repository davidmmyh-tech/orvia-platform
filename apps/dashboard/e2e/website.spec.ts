import { runSql } from "@orvistra/testing/e2e";
import { API_DIR, E2E_DATABASE_URL, E2E_REDIS_URL } from "./env";
import { expect, openNavGroups, test } from "./test";
import { prepareWorkspace, signUpAndVerify, useArabic } from "./journeys";
import { uniqueEmail } from "./outbox";

/**
 * Gives the workspace in the page's address what a store needs to be public, without the journey
 * billing.spec.ts already covers: its account pays for the test package, and staff gave the
 * workspace its website.
 */
function payAndGiveWebsite(pageUrl: string): void {
  const workspaceId = /\/w\/([0-9a-f-]{36})\//.exec(pageUrl)![1]!;
  runSql(
    { databaseUrl: E2E_DATABASE_URL, redisUrl: E2E_REDIS_URL, apiDir: API_DIR },
    `BEGIN;
INSERT INTO subscriptions (id, account_id, status, package_id, period, start_key, created_at, activated_at)
  SELECT gen_random_uuid(), account_id, 'active', '00000000-0000-4000-8000-0000000000e1', 'month_1', gen_random_uuid(), now(), now() FROM workspaces WHERE id = '${workspaceId}';
UPDATE workspaces SET website_given_at = now() WHERE id = '${workspaceId}';
-- No payment ran, so no credits were given with the plan: a pack's worth, for the team's work on the site.
INSERT INTO credit_balances (account_id, packs, updated_at) SELECT account_id, 500, now() FROM workspaces WHERE id = '${workspaceId}'
  ON CONFLICT (account_id) DO UPDATE SET packs = 500;
COMMIT;`,
  );
}

/** The paid period of the workspace's account, whose package includes a store's own domain. */
function includeOwnDomain(pageUrl: string): void {
  const workspaceId = /\/w\/([0-9a-f-]{36})\//.exec(pageUrl)![1]!;
  runSql(
    { databaseUrl: E2E_DATABASE_URL, redisUrl: E2E_REDIS_URL, apiDir: API_DIR },
    `BEGIN;
WITH paid AS (INSERT INTO payments (id, account_id, kind, purpose, package_version_id, billing_period, provider, amount, currency, status, simulated, created_at)
  SELECT gen_random_uuid(), account_id, 'charge', 'subscription_start', '00000000-0000-4000-8000-0000000000e2', 'month_1', 'simulated', 10000, 'EGP', 'succeeded', true, now() FROM workspaces WHERE id = '${workspaceId}' RETURNING id, account_id)
INSERT INTO subscription_periods (id, subscription_id, number, starts_at, ends_at, package_version_id, period, currency, amount, name, limits, rollover_enabled, includes_own_domain, payment_id)
  SELECT gen_random_uuid(), s.id, 1, now(), now() + interval '30 days', v.id, 'month_1', 'EGP', 10000, v.name, v.limits, false, true, paid.id
  FROM paid JOIN subscriptions s ON s.account_id = paid.account_id JOIN package_versions v ON v.id = '00000000-0000-4000-8000-0000000000e2';
COMMIT;`,
  );
}

test.describe("a workspace's website (docs/features/sites/store.md)", () => {
  test("an owner sets up the store: the offered address, then another, and sees why it cannot be published yet", async ({ page }, testInfo) => {
    await signUpAndVerify(page, uniqueEmail(testInfo, "owner"), "Test Business 70");
    await page.getByRole("link", { name: "Your website", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Your website" })).toBeVisible();
    await expect(page.getByLabel("Status: Draft")).toBeVisible();
    await expect(page.getByText("Choose an address and languages to start your store.")).toBeVisible();

    // The address is offered from the workspace's name, and the API says it is free.
    const address = page.getByLabel("Address", { exact: true });
    await expect(address).toHaveValue("test-business-70");
    await expect(page.getByText(".stores.test")).toBeVisible();
    await expect(page.getByText("This address is free.")).toBeVisible();

    // A reserved name is refused while it is typed.
    await address.fill("admin");
    await expect(page.getByText("This address is reserved. Choose another.")).toBeVisible();

    await address.fill("test-store-70");
    await expect(page.getByText("This address is free.")).toBeVisible();
    await page.getByRole("checkbox", { name: "Arabic" }).click();
    const saved = page.waitForResponse((response) => response.request().method() === "PUT" && response.url().endsWith("/store"));
    await page.getByRole("button", { name: "Save" }).click();
    expect((await saved).status()).toBe(200);

    const facts = page.getByRole("region", { name: "Address and languages" });
    await expect(facts.getByText("test-store-70.stores.test")).toBeVisible();
    await expect(facts.getByText("English and Arabic")).toBeVisible();
    // A new account is the free account: it builds and previews, and publishing needs a plan.
    await expect(page.getByText("Building and previewing your store are free. To publish it, choose a plan.")).toBeVisible();
    await expect(page.getByRole("link", { name: "Go to billing" })).toBeVisible();

    // Once set up, the store has a preview link: one address, the same after a reload, opened in a new tab.
    const open = page.getByRole("link", { name: "Open the preview" });
    await expect(open).toHaveAttribute("href", /^https:\/\/preview\.stores\.test\/[A-Za-z0-9_-]{43}$/);
    await expect(open).toHaveAttribute("target", "_blank");
    const first = await open.getAttribute("href");
    // The owner resets it: the address changes.
    await page.getByRole("button", { name: "Reset the link" }).click();
    const dialog = page.getByRole("dialog", { name: "Reset the preview link?" });
    await dialog.getByRole("button", { name: "Reset the link" }).click();
    await expect(dialog.getByRole("status")).toHaveText("The old link no longer works. Your new link is ready.");
    await dialog.getByRole("button", { name: "Done" }).click();
    await expect(open).not.toHaveAttribute("href", first!);
    const second = await open.getAttribute("href");

    // The facts stay after a reload, and open again with Edit.
    await page.reload();
    await expect(facts.getByText("test-store-70.stores.test")).toBeVisible();
    await expect(open).toHaveAttribute("href", second!);
    await facts.getByRole("button", { name: "Edit" }).click();
    await expect(facts.getByLabel("Address", { exact: true })).toHaveValue("test-store-70");
    await facts.getByRole("button", { name: "Cancel" }).click();
    await expect(facts.getByText("test-store-70.stores.test")).toBeVisible();
  });

  test("an owner on a plan writes the store's policies, publishes it, and takes it back to a draft (docs/features/sites/publishing.md)", async ({ page }, testInfo) => {
    // A long journey with a worker's run in it.
    test.setTimeout(180_000);
    // The stores app is not part of this suite: the editor's preview frame gets an empty page.
    await page.route("https://preview.stores.test/**", (route) => route.fulfill({ contentType: "text/html", body: "<!doctype html><title>preview</title>" }));
    await signUpAndVerify(page, uniqueEmail(testInfo, "owner"), "Test Business 74");
    await page.getByRole("link", { name: "Your website", exact: true }).click();
    await page.getByLabel("Address", { exact: true }).fill("test-store-74");
    await expect(page.getByText("This address is free.")).toBeVisible();
    await page.getByRole("button", { name: "Save" }).click();
    const publishing = page.getByRole("region", { name: "Publishing" });
    // On the free account: a draft, with no way to publish offered.
    await expect(publishing.getByText("Your store is a draft. Nobody outside your team can see it.")).toBeVisible();
    await expect(publishing.getByRole("button", { name: "Publish" })).toHaveCount(0);

    payAndGiveWebsite(page.url());
    await page.reload();
    // Paid for, and still not publishable: a store states its four policies first.
    await expect(page.getByText("Write your store's four policies to publish it: returns, shipping, privacy and terms of sale.")).toBeVisible();
    await expect(publishing.getByRole("button", { name: "Publish" })).toHaveCount(0);
    await page.getByRole("link", { name: "Write the policies" }).click();
    const settings = page.getByRole("form", { name: "Your site's settings" });
    await settings.getByRole("button", { name: "Policies" }).click();
    const policies = { "Returns and refunds": "returns", "Shipping and delivery": "shipping", "Privacy policy": "privacy", "Terms of sale": "terms" };
    for (const [label, key] of Object.entries(policies)) {
      const saved = page.waitForResponse((response) => response.request().method() === "PATCH" && response.url().endsWith("/store/site") && (response.request().postData() ?? "").includes(`site.policies.${key}`));
      await settings.getByLabel(label).fill(`Test policy: ${key}.`);
      expect((await saved).status()).toBe(200);
    }
    await page.getByRole("link", { name: "Back to your website" }).click();

    await expect(page.getByText("This workspace has its website, so its store can be public.")).toBeVisible();
    await publishing.getByRole("button", { name: "Publish" }).click();
    const confirm = page.getByRole("dialog", { name: "Publish your store?" });
    await expect(confirm.getByText("It becomes public at once at test-store-74.stores.test.")).toBeVisible();
    const published = page.waitForResponse((response) => response.request().method() === "POST" && response.url().endsWith("/store/publish"));
    await confirm.getByRole("button", { name: "Publish" }).click();
    expect((await published).status()).toBe(200);
    await expect(page.getByLabel("Status: Published")).toBeVisible();
    await expect(publishing.getByRole("link", { name: "test-store-74.stores.test", exact: true })).toHaveAttribute("href", "https://test-store-74.stores.test");
    // A public store is told how to reach search engines, with its sitemap's address (docs/features/sites/seo.md).
    await expect(publishing.getByRole("link", { name: "https://test-store-74.stores.test/sitemap.xml" })).toBeVisible();
    // It stays published after a reload.
    await page.reload();
    await expect(page.getByLabel("Status: Published")).toBeVisible();

    // On a public store the Web designer's draft is a proposal (docs/features/sites/fill.md): nothing changes until the owner approves.
    await prepareWorkspace(page);
    await page.getByRole("link", { name: "Edit your site" }).click();
    await page.getByRole("button", { name: "Draft my site" }).click();
    const asking = page.getByRole("dialog", { name: "Have your Web designer draft your site?" });
    await expect(asking.getByText("On a public store nothing changes until you approve what they made.", { exact: false })).toBeVisible();
    await asking.getByRole("switch", { name: "Ask your Designer for pictures" }).click();
    await asking.getByLabel("Anything to tell your team? (optional)").fill(JSON.stringify({ "home.hero.title": { en: "Proposed by the team" } }));
    await asking.getByRole("button", { name: "Draft" }).click();
    await expect(page.getByText("Your Web designer proposes changes to your site.")).toBeVisible({ timeout: 60_000 });
    await expect(page.getByText(/^Home: opening: Title$/)).toBeVisible();
    // The store's own settings are as they were: read again from the API, not from this page.
    await page.reload();
    await expect(page.getByText("Your Web designer proposes changes to your site.")).toBeVisible();
    await expect(page.getByText("Approve or discard the proposal to edit your site again.")).toBeVisible();
    const approved = page.waitForResponse((response) => response.request().method() === "POST" && response.url().endsWith("/approve"));
    await page.getByRole("button", { name: "Approve" }).click();
    expect((await approved).status()).toBe(200);
    await expect(page.getByText("Approved. Your store shows the changes now.")).toBeVisible();
    await settings.getByRole("button", { name: "Home: opening" }).click();
    await expect(settings.getByLabel("Title")).toHaveValue("Proposed by the team");
    await page.getByRole("link", { name: "Back to your website" }).click();

    // Its own domain (docs/features/sites/own-domains.md): not on this plan, then on one that includes it. The simulated service finds every record.
    const domain = page.getByRole("region", { name: "Your domain" });
    await expect(domain.getByText("Your plan doesn't include your own domain. Choose one that does to connect it.")).toBeVisible();
    includeOwnDomain(page.url());
    await page.reload();
    await domain.getByLabel("Domain name").fill("test-brand-74.com");
    await domain.getByRole("button", { name: "Connect the domain" }).click();
    await expect(domain.getByText("Connected", { exact: true })).toBeVisible();
    await expect(domain.getByText(/send test-brand-74\.com to https:\/\/www\.test-brand-74\.com/)).toBeVisible();
    await expect(publishing.getByRole("link", { name: "www.test-brand-74.com", exact: true })).toHaveAttribute("href", "https://www.test-brand-74.com");
    await domain.getByRole("button", { name: "Remove the domain" }).click();
    await page.getByRole("dialog", { name: "Remove www.test-brand-74.com?" }).getByRole("button", { name: "Remove the domain" }).click();
    await expect(domain.getByRole("button", { name: "Connect the domain" })).toBeVisible();
    await expect(publishing.getByRole("link", { name: "test-store-74.stores.test", exact: true })).toBeVisible();

    await publishing.getByRole("button", { name: "Unpublish" }).click();
    const back = page.getByRole("dialog", { name: "Take your store back to a draft?" });
    const unpublished = page.waitForResponse((response) => response.request().method() === "DELETE" && response.url().endsWith("/store/publish"));
    await back.getByRole("button", { name: "Unpublish" }).click();
    expect((await unpublished).status()).toBe(200);
    await expect(page.getByLabel("Status: Draft")).toBeVisible();
    await expect(publishing.getByRole("button", { name: "Publish" })).toBeVisible();
  });

  test("an owner edits the site: each change is saved as it is made, with nothing to press (docs/features/sites/editor.md)", async ({ page }, testInfo) => {
    // The stores app is not part of this suite: the preview's frame gets an empty page (the sites e2e covers what it draws).
    await page.route("https://preview.stores.test/**", (route) => route.fulfill({ contentType: "text/html", body: "<!doctype html><title>preview</title>" }));
    await signUpAndVerify(page, uniqueEmail(testInfo, "owner"), "Test Business 75");
    await page.getByRole("link", { name: "Your website", exact: true }).click();
    await page.getByLabel("Address", { exact: true }).fill("test-store-75");
    await expect(page.getByText("This address is free.")).toBeVisible();
    await page.getByRole("button", { name: "Save" }).click();

    await page.getByRole("link", { name: "Edit your site" }).click();
    await expect(page.getByRole("heading", { name: "Edit your site" })).toBeVisible();
    await expect(page.getByText("Every change is saved as you make it. A published store shows it within seconds.")).toBeVisible();
    await expect(page.getByTitle("Preview of your site")).toHaveAttribute("src", /^https:\/\/preview\.stores\.test\/[A-Za-z0-9_-]{43}$/);
    const settings = page.getByRole("form", { name: "Your site's settings" });
    await expect(settings.getByRole("button", { name: "Save" })).toHaveCount(0);

    // Typing is saved after a pause, by itself.
    await settings.getByRole("button", { name: "Home: opening" }).click();
    const typed = page.waitForResponse((response) => response.request().method() === "PATCH" && response.url().endsWith("/store/site"));
    await settings.getByLabel("Title").fill("Bags that last");
    expect((await typed).status()).toBe(200);

    // A list is edited one item at a time, and saved with Done.
    await settings.getByRole("button", { name: "All settings" }).click();
    await settings.getByRole("button", { name: "Home: highlights" }).click();
    await settings.getByRole("button", { name: "Add an item" }).click();
    await settings.getByRole("list").getByLabel("Title").fill("Made by hand");
    const listed = page.waitForResponse((response) => response.request().method() === "PATCH" && response.url().endsWith("/store/site"));
    await settings.getByRole("button", { name: "Done" }).click();
    expect((await listed).status()).toBe(200);
    await expect(page.getByRole("alert")).toHaveCount(0);

    // Both are there after a reload.
    await page.reload();
    await settings.getByRole("button", { name: "Home: opening" }).click();
    await expect(settings.getByLabel("Title")).toHaveValue("Bags that last");
    await settings.getByRole("button", { name: "All settings" }).click();
    await settings.getByRole("button", { name: "Home: highlights" }).click();
    await expect(settings.getByRole("list").getByText("Made by hand")).toBeVisible();

    await page.getByRole("link", { name: "Back to your website" }).click();
    await expect(page.getByRole("heading", { name: "Your website" })).toBeVisible();

    // Another template, looked at first and then chosen (docs/features/sites/templates.md): what was written goes along.
    await page.getByRole("link", { name: "See the templates" }).click();
    await page.getByRole("list", { name: "Templates" }).getByRole("button", { name: "View Showcase" }).click();
    // It opens on the template's sample store; the owner's own store is the other tab.
    await page.getByRole("dialog", { name: "Showcase" }).getByRole("tab", { name: "Your store" }).click();
    await expect(page.getByTitle("Your store in Showcase")).toBeVisible();
    await page.getByRole("button", { name: "Use Showcase" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Use Showcase" }).click();
    await expect(page.getByText("Your store uses Showcase now.")).toBeVisible();
    await page.getByRole("link", { name: "Back to your website" }).click();
    await page.getByRole("link", { name: "Edit your site" }).click();
    await settings.getByRole("button", { name: "Home: the product on stage" }).click();
    await expect(settings.getByLabel("Title")).toHaveValue("Bags that last");
    await expect(settings.getByRole("button", { name: "Home: highlights" })).toHaveCount(0);
  });

  test("an owner has the Web designer draft the site and the Designer make its pictures, and sees what they made and what it took (docs/features/sites/fill.md)", async ({ page }, testInfo) => {
    // Two worker runs, the first with three pictures: longer than a test's usual minute.
    test.setTimeout(180_000);
    await page.route("https://preview.stores.test/**", (route) => route.fulfill({ contentType: "text/html", body: "<!doctype html><title>preview</title>" }));
    await signUpAndVerify(page, uniqueEmail(testInfo, "owner"), "Test Business 76");
    await page.getByRole("link", { name: "Your website", exact: true }).click();
    await page.getByLabel("Address", { exact: true }).fill("test-store-76");
    await expect(page.getByText("This address is free.")).toBeVisible();
    await page.getByRole("button", { name: "Save" }).click();
    await prepareWorkspace(page);

    await page.getByRole("link", { name: "Edit your site" }).click();
    const settings = page.getByRole("form", { name: "Your site's settings" });
    await page.getByRole("button", { name: "Draft my site" }).click();
    const dialog = page.getByRole("dialog", { name: "Have your Web designer draft your site?" });
    await expect(dialog.getByText("Everything on this list uses AI credits", { exact: false })).toBeVisible();
    // No place has a picture yet, so the Designer is asked too unless the owner says no.
    await expect(dialog.getByRole("switch", { name: "Ask your Designer for pictures" })).toBeChecked();
    // The simulated model repeats what it is asked, and the note comes first: a note that is the answer in JSON is what it "writes".
    await dialog.getByLabel("Anything to tell your team? (optional)").fill(JSON.stringify({ "home.hero.title": { en: "Bags stitched by hand" }, "about.text": { en: "Every bag is made in Cairo." } }));
    await dialog.getByRole("button", { name: "Draft" }).click();
    await expect(dialog).toBeHidden();

    // The worker runs both at once; the page says how it ended, and the texts and pictures are in the form.
    await expect(page.getByText(/Your Web designer drafted your site\. Read it and change what is not right\. Texts and layout choices written: 2\. Pictures made by your Designer: 3 of 3\. Credits used: [1-9]\d*\./)).toBeVisible({ timeout: 60_000 });
    await settings.getByRole("button", { name: "Home: opening" }).click();
    await expect(settings.getByLabel("Title")).toHaveValue("Bags stitched by hand");
    await expect(settings.getByRole("button", { name: "Remove the picture: Picture" })).toBeVisible();
    await page.getByRole("button", { name: "OK", exact: true }).click();

    // One section again: its picture is kept unless a new one is asked for. Nothing usable in the answer: said, and nothing changes.
    await settings.getByRole("button", { name: "Draft this section again" }).click();
    const again = page.getByRole("dialog", { name: "Have “Home: opening” drafted again?" });
    await expect(again.getByRole("switch", { name: "Ask your Designer for pictures" })).not.toBeChecked();
    await again.getByRole("button", { name: "Draft" }).click();
    await expect(page.getByText("Your Web designer couldn't draft your site. Nothing usable came back.", { exact: false })).toBeVisible({ timeout: 30_000 });
    // The form is locked while a run goes; open again, the section has what it had.
    await expect(settings.getByLabel("Title")).toHaveValue("Bags stitched by hand");
  });

  test("an owner asks the Videographer from a video setting: the work goes on with the window closed, and approving puts the video in the setting (docs/features/videos.md)", async ({ page }, testInfo) => {
    // A worker run with a video: longer than a test's usual minute.
    test.setTimeout(180_000);
    await page.route("https://preview.stores.test/**", (route) => route.fulfill({ contentType: "text/html", body: "<!doctype html><title>preview</title>" }));
    await signUpAndVerify(page, uniqueEmail(testInfo, "owner"), "Test Business 79");
    await page.getByRole("link", { name: "Your website", exact: true }).click();
    await page.getByLabel("Address", { exact: true }).fill("test-store-79");
    await expect(page.getByText("This address is free.")).toBeVisible();
    await page.getByRole("button", { name: "Save" }).click();
    // The team works from the brief: without it the task would wait.
    await prepareWorkspace(page);

    await page.getByRole("link", { name: "Edit your site" }).click();
    const settings = page.getByRole("form", { name: "Your site's settings" });
    await settings.getByRole("button", { name: "Home: opening" }).click();
    await expect(settings.getByText("Your team hasn't made a video yet.", { exact: false })).toBeVisible();
    await settings.getByRole("button", { name: "Ask the Videographer" }).click();

    // The studio's own ask, in a window.
    const asking = page.getByRole("dialog", { name: "Ask your Videographer" });
    await asking.getByRole("button", { name: "Add pictures", exact: true }).click();
    const library = page.getByRole("dialog", { name: "Add pictures" });
    const data = await page.evaluate(() => {
      const canvas = document.createElement("canvas");
      canvas.width = 640;
      canvas.height = 480;
      const context = canvas.getContext("2d")!;
      context.fillStyle = "#2563eb";
      context.fillRect(0, 0, 640, 480);
      context.fillStyle = "#ffffff";
      context.fillRect(220, 140, 200, 200);
      return canvas.toDataURL("image/png").split(",")[1]!;
    });
    await library.locator('input[type="file"]').setInputFiles([{ name: "tote.png", mimeType: "image/png", buffer: Buffer.from(data, "base64") }]);
    await expect(library.getByRole("checkbox", { name: "tote.png" })).toHaveAttribute("aria-checked", "true");
    await library.getByRole("button", { name: "Add 1 picture" }).click();
    // Opened from a place on the store that plays it over and over: the loop is on.
    await expect(asking.getByRole("switch", { name: "A loop" })).toBeChecked();
    await asking.getByRole("button", { name: "Ask the Videographer" }).click();
    await expect(asking.getByRole("article", { name: "Video" })).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("editor-video-asked.png") });

    // Closed: the work goes on, and the setting says so until the video is ready.
    await page.keyboard.press("Escape");
    await expect(asking).toHaveCount(0);
    await expect(settings.getByText(/^(Your team is making a video for this place\.|A video for this place is ready for you to review\.)$/)).toBeVisible();
    await expect(settings.getByText("A video for this place is ready for you to review.")).toBeVisible({ timeout: 60_000 });
    // Still known after the page is read again.
    await page.reload();
    await settings.getByRole("button", { name: "Home: opening" }).click();
    await settings.getByRole("button", { name: "Review the video" }).click();

    // The draft, with what approving does here said first; nothing of the store has changed yet.
    const review = page.getByRole("dialog", { name: "Ask your Videographer" });
    await expect(review.getByText("Approving puts this video here. Your store is a draft: nobody sees it until you publish.")).toBeVisible();
    await expect(review.getByLabel("The video").or(review.getByText("The video can't be played here. It may no longer be in your files."))).toBeVisible();
    await expect(review.getByText(/^Credits this draft used: /)).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("editor-video-review.png") });
    const saved = page.waitForResponse((response) => response.request().method() === "PATCH" && response.url().endsWith("/store/site"));
    await review.getByRole("button", { name: "Approve: Video" }).click();
    const save = await saved;
    expect(save.status()).toBe(200);
    expect(Object.keys((save.request().postDataJSON() as { changes: object }).changes)).toEqual(["home.hero.video"]);
    await expect(review).toHaveCount(0);

    // The setting holds it: chosen in the list, also after a reload, and it waits on nothing.
    const videos = settings.getByRole("list", { name: /^Choose a video: / });
    await expect(videos.getByRole("button", { pressed: true })).toHaveCount(1);
    await expect(settings.getByRole("button", { name: "Ask the Videographer" })).toBeVisible();
    await page.reload();
    await settings.getByRole("button", { name: "Home: opening" }).click();
    await expect(videos.getByRole("button", { pressed: true })).toHaveCount(1);
    await page.screenshot({ path: testInfo.outputPath("editor-video-set.png"), fullPage: true });
  });

  test("an address another store has is refused", async ({ page }, testInfo) => {
    await signUpAndVerify(page, uniqueEmail(testInfo, "owner"), "Test Business 71");
    await page.getByRole("link", { name: "Your website", exact: true }).click();
    await page.getByLabel("Address", { exact: true }).fill("test-store-71");
    await expect(page.getByText("This address is free.")).toBeVisible();
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByRole("region", { name: "Address and languages" }).getByText("test-store-71.stores.test")).toBeVisible();

    // A second account, in a browser of its own, wants the same address.
    const other = await page.context().browser()!.newContext();
    await openNavGroups(other);
    const otherPage = await other.newPage();
    await signUpAndVerify(otherPage, uniqueEmail(testInfo, "second"), "Test Business 72");
    await otherPage.getByRole("link", { name: "Your website", exact: true }).click();
    await otherPage.getByLabel("Address", { exact: true }).fill("test-store-71");
    await expect(otherPage.getByText("Another store has this address. Choose another.")).toBeVisible();
    await other.close();
  });

  test("in Arabic: the page reads right to left and sets the store up", async ({ page }, testInfo) => {
    await useArabic(page);
    await signUpAndVerify(page, uniqueEmail(testInfo, "owner"), "Test Business 73", "ar");
    await page.getByRole("link", { name: "موقعك", exact: true }).click();
    await expect(page.getByRole("heading", { name: "موقعك" })).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.locator("html")).toHaveAttribute("lang", "ar");
    await expect(page.getByLabel("الحالة: مسودة")).toBeVisible();
    await page.getByLabel("العنوان", { exact: true }).fill("test-store-73");
    await expect(page.getByText("العنوان ده متاح.")).toBeVisible();
    await page.getByRole("button", { name: "احفظ" }).click();
    const facts = page.getByRole("region", { name: "العنوان واللغات" });
    await expect(facts.getByText("test-store-73.stores.test")).toBeVisible();
    await expect(page.getByText("بناء متجرك ومعاينته ببلاش. عشان تنشره، اختار باقة.")).toBeVisible();
  });
});
