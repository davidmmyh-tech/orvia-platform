import { expect, test } from "./test";
import { prepareWorkspace, signUpAndVerify } from "./journeys";
import { uniqueEmail } from "./outbox";

/** The chat with your Team lead (docs/features/ai-and-chat.md, Chats). */
test.describe("the chat with your Team lead", () => {
  test("an owner starts a chat from the menu, gets an answer, finds it in the list, renames it and starts another", async ({ page }, testInfo) => {
    await signUpAndVerify(page, uniqueEmail(testInfo, "owner"), "Test Business 90");
    await prepareWorkspace(page);
    await page.getByRole("link", { name: "Chat", exact: true }).click();
    await expect(page).toHaveURL(/\/w\/[0-9a-f-]{36}$/);
    const chats = page.getByRole("complementary", { name: "Chats" });
    await expect(chats.getByText("No chats yet. Start one: your Team lead answers from your brief.")).toBeVisible();

    await page.screenshot({ path: testInfo.outputPath("empty.png") });

    await page.getByRole("textbox", { name: "Message" }).fill("Ideas for a spring sale");
    await page.getByRole("textbox", { name: "Message" }).press("Enter");
    await expect(page.getByText("Test reply: Ideas for a spring sale")).toBeVisible();
    await expect(page).toHaveURL(/\/w\/[0-9a-f-]{36}\?c=[0-9a-f-]{36}$/);
    await expect(chats.getByRole("button", { name: /^Ideas for a spring sale/ })).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("chat.png") });
    // The same screen at a phone's width: the conversation alone, the list one tap away.
    await page.setViewportSize({ width: 390, height: 800 });
    await page.screenshot({ path: testInfo.outputPath("chat-phone.png") });
    await page.setViewportSize({ width: 1280, height: 720 });

    await chats.getByRole("button", { name: "More for Ideas for a spring sale" }).click();
    await page.getByRole("menuitem", { name: "Rename" }).click();
    const dialog = page.getByRole("dialog", { name: "Rename this chat" });
    await dialog.getByRole("textbox", { name: "Name" }).fill("Spring plans");
    await dialog.getByRole("button", { name: "Save" }).click();
    await expect(chats.getByRole("button", { name: /^Spring plans/ })).toBeVisible();

    // A new chat is a page of its own; the first stays in the list and opens again as it was.
    await chats.getByRole("button", { name: "New chat" }).click();
    await expect(page.getByText("Test reply: Ideas for a spring sale")).toHaveCount(0);
    await chats.getByRole("button", { name: /^Spring plans/ }).click();
    await expect(page.getByText("Test reply: Ideas for a spring sale")).toBeVisible();
  });

  test("the Team lead proposes a campaign as a card; confirming it starts the campaign and its plan (docs/features/ai-and-chat.md, Proposals)", async ({ page }, testInfo) => {
    await signUpAndVerify(page, uniqueEmail(testInfo, "owner"), "Test Business 94");
    await prepareWorkspace(page);
    await page.getByRole("link", { name: "Chat", exact: true }).click();
    // The simulated model repeats the message, so a message holding a block comes back with it.
    const block = "```proposal campaign {\"goal\": \"Spring sale\", \"tasks\": [{\"role\": \"copywriter\", \"what\": \"A page for the sale\"}, {\"role\": \"social\", \"what\": \"Three posts\", \"waitsFor\": 1}]} ```";
    await page.getByRole("textbox", { name: "Message" }).fill(`Plan our spring sale ${block}`);
    await page.getByRole("textbox", { name: "Message" }).press("Enter");
    const card = page.getByRole("region", { name: "A campaign for your team" });
    await expect(card).toBeVisible();
    await expect(card.getByRole("listitem")).toHaveText(["1.Copywriter: A page for the sale", "2.Social manager: Three posts (after task 1)"]);
    // The reply shows its words only: the block is the card.
    await expect(page.getByText("Test reply: Plan our spring sale", { exact: true })).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("proposal.png") });
    await card.getByRole("button", { name: "Confirm" }).click();
    await expect(card.getByText("With your team")).toBeVisible();
    await card.getByRole("link", { name: "Open the campaign's plan" }).click();
    await expect(page).toHaveURL(/\/campaigns\/[0-9a-f-]{36}\/plan$/);
    await expect(page.getByText("A page for the sale")).toBeVisible();
  });
});
