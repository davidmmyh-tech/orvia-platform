import type { Page } from "@playwright/test";
import { addPhoto, proposing, say, send, shot, slowly, video, workspaceOf } from "./chat";
import { API_PORT } from "./env";
import { prepareWorkspace, signUpAndVerify, useArabic } from "./journeys";
import { uniqueEmail } from "./outbox";
import { expect, test } from "./test";

/**
 * What a person writes right after a card, or after a draft came back, may change it
 * (docs/features/ai-and-chat.md, When a card is outdated): neither is offered to confirm or
 * approve while that is answered, nor once a newer card is there in its place.
 */
const WORDS = {
  en: {
    business: "Test Business 211",
    chat: "Team chat",
    message: "Message",
    add: "Add pictures",
    addOne: "Add 1 picture",
    card: "Work for your team",
    confirm: "Confirm",
    notNow: "Not now",
    held: "Waiting for the reply to the last message, as it may change this.",
    cardOutdated: "Outdated",
    cardReplaced: "A newer version took its place, so this one can't be confirmed.",
    newer: "See the newer one",
    video: "Video",
    approve: "Approve: Video",
    draftOutdated: "Outdated",
    draftChanging: /^A newer version of this waits for you to confirm it\./,
    draftReplaced: "A newer version took its place.",
    approved: "Approved",
  },
  ar: {
    business: "Test Business 212",
    chat: "شات الفريق",
    message: "رسالة",
    add: "ضيف صور",
    addOne: "ضيف صورة واحدة",
    card: "شغل لفريقك",
    confirm: "أكّد",
    notNow: "مش دلوقتي",
    held: /^(مستني|مستنية) الرد على آخر رسالة/,
    cardOutdated: "قديم",
    cardReplaced: "فيه نسخة أحدث خدت مكانه، فمش هينفع يتأكّد.",
    newer: "شوف الأحدث",
    video: "فيديو",
    approve: "وافق: فيديو",
    draftOutdated: "قديمة",
    draftChanging: /^فيه نسخة أحدث من دي مستنياك تأكّدها\./,
    draftReplaced: "فيه نسخة أحدث خدت مكانها.",
    approved: "اتوافق عليها",
  },
} as const;

/** The id of the draft that waits for the person, which the Team chat names to change it. */
const waitingDraft = (page: Page) =>
  page.evaluate(async (url) => ((await (await fetch(url, { credentials: "include" })).json()) as { data: { items: Array<{ taskId: string; status: string }> } }).data.items.find((task) => task.status === "in_review")!.taskId, `http://localhost:${API_PORT}/v1/workspaces/${workspaceOf(page)}/team/tasks`);

test.describe("work that something said later changes", () => {
  test.use({ viewport: { width: 1280, height: 900 } });

  for (const locale of ["en", "ar"] as const) {
    const words = WORDS[locale];

    test(`a card, and then its draft, wait while the next message is answered, show as outdated once a newer one is there, and lead to it (${locale})`, async ({ page }, info) => {
      test.setTimeout(240_000);
      if (locale === "ar") await useArabic(page);
      await signUpAndVerify(page, uniqueEmail(info, "owner"), words.business, locale);
      await prepareWorkspace(page);
      await page.getByRole("link", { name: words.chat, exact: true }).click();
      const photo = await addPhoto(page, words);
      await say(page, words, `A video of the mug ${proposing(video(photo, "Slow and calm"))}`);
      const cards = page.getByRole("region", { name: words.card });

      // Written right after the card, before it was confirmed.
      const first = cards.nth(0);
      await expect(first.getByRole("button", { name: words.confirm })).toBeEnabled();
      await send(page, words, `Warmer ${slowly()} ${proposing(video(photo, "Warm light"))}`);
      await expect(first.getByRole("button", { name: words.confirm })).toBeDisabled();
      await expect(first.getByText(words.held)).toBeVisible();

      // The newer card took its place: nothing to confirm here, and the way there.
      const second = cards.nth(1);
      await expect(second.getByRole("button", { name: words.confirm })).toBeEnabled({ timeout: 30_000 });
      await expect(first.getByText(words.cardOutdated, { exact: true }).first()).toBeVisible();
      await expect(first.getByText(words.cardReplaced)).toBeVisible();
      await expect(first.getByRole("button", { name: words.confirm })).toHaveCount(0);
      await expect(first.getByRole("button", { name: words.notNow })).toHaveCount(0);
      await shot(page, info, `card-outdated-${locale}`, first);
      await first.getByRole("button", { name: words.newer }).click();
      await expect(second).toBeFocused();
      // Read again from the start it is the same: the API says it, not this page.
      await page.reload();
      await expect(first.getByText(words.cardReplaced)).toBeVisible();

      await second.getByRole("button", { name: words.confirm }).click();
      const draft = page.getByRole("article", { name: words.video }).first();
      const approve = draft.getByRole("button", { name: words.approve });
      await expect(approve).toBeVisible({ timeout: 60_000 });
      const made = await waitingDraft(page);

      // The same for a draft that waits for Approve.
      await send(page, words, `Shorter ${slowly()} ${proposing(video(photo, "Shorter", made))}`);
      await expect(approve).toBeDisabled();
      await expect(draft.getByText(words.held)).toBeVisible();
      const third = cards.nth(2);
      await expect(third.getByRole("button", { name: words.confirm })).toBeEnabled({ timeout: 30_000 });
      await expect(draft.getByText(words.draftOutdated, { exact: true })).toBeVisible();
      await expect(draft.getByText(words.draftChanging)).toBeVisible();
      await expect(approve).toHaveCount(0);
      await shot(page, info, `draft-changing-${locale}`, draft.getByText(words.draftChanging));
      await draft.getByRole("button", { name: words.newer }).click();
      await expect(third).toBeFocused();

      // The newer one put aside: the draft waits for an answer again, as it was.
      await third.getByRole("button", { name: words.notNow }).click();
      await expect(approve).toBeEnabled();
      await expect(draft.getByText(words.draftOutdated, { exact: true })).toHaveCount(0);

      // Asked once more, and confirmed: the new draft is the one to approve, and there is no other.
      await say(page, words, `Shorter after all ${proposing(video(photo, "Shorter", made))}`);
      await cards.nth(3).getByRole("button", { name: words.confirm }).click();
      await expect(draft.getByText(words.draftReplaced, { exact: true })).toBeVisible();
      await expect(approve).toHaveCount(0);
      await shot(page, info, `draft-replaced-${locale}`, draft);
      const next = page.getByRole("article", { name: words.video }).nth(1);
      await expect(next.getByRole("button", { name: words.approve })).toBeEnabled({ timeout: 60_000 });
      expect(await waitingDraft(page)).not.toBe(made);
      await next.getByRole("button", { name: words.approve }).click();
      await expect(next.getByText(words.approved, { exact: true })).toBeVisible();
      await shot(page, info, `draft-newer-approved-${locale}`, next);
    });
  }
});
