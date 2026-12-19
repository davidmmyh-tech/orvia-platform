import { type Page } from "@playwright/test";
import { expect, test } from "./test";
import { goFromMenu, LABELS, MENU_LABELS, openUserMenu, openWorkspaceMenu, PASSWORD, signIn, signOut, signUpAndVerify, useArabic } from "./journeys";
import { emailTo, linkIn, uniqueEmail } from "./outbox";

const COPY = {
  en: {
    workspaces: "Workspaces",
    addOpen: "Add workspace",
    name: "Name",
    add: "Add",
    members: "Members",
    inviteOpen: "Invite someone",
    inviteEmail: "Their email",
    send: "Send invite",
    sent: "Invite sent to",
    done: "Done",
    yourName: "Your name",
    password: "Password",
    confirm: "Confirm password",
    join: "Join",
  },
  ar: {
    workspaces: "مساحات العمل",
    addOpen: "إضافة مساحة عمل",
    name: "الاسم",
    add: "إضافة",
    members: "الأعضاء",
    inviteOpen: "دعوة شخص",
    inviteEmail: "بريده الإلكتروني",
    send: "إرسال الدعوة",
    sent: "أُرسلت الدعوة إلى",
    done: "تم",
    yourName: "اسمك",
    password: "كلمة المرور",
    confirm: "تأكيد كلمة المرور",
    join: "انضمام",
  },
} as const;

/** The owner adds `second`, then invites `memberEmail` to it alone, and signs out. */
async function inviteToSecondWorkspace(page: Page, locale: "en" | "ar", second: string, memberEmail: string) {
  const c = COPY[locale];
  await goFromMenu(page, c.workspaces, locale);
  await page.getByRole("button", { name: c.addOpen }).click();
  await page.getByRole("dialog").getByRole("textbox", { name: c.name }).fill(second);
  await page.getByRole("button", { name: c.add, exact: true }).click();
  await expect(page.getByRole("rowheader", { name: second })).toBeVisible();

  await goFromMenu(page, c.members, locale);
  await page.getByRole("button", { name: c.inviteOpen }).click();
  await page.getByLabel(c.inviteEmail).fill(memberEmail);
  await page.getByRole("checkbox", { name: second }).click();
  await page.getByRole("button", { name: c.send }).click();
  await expect(page.getByRole("status").filter({ hasText: c.sent })).toBeVisible();
  await page.getByRole("button", { name: c.done }).click();
  await expect(page.getByRole("rowheader", { name: memberEmail })).toBeVisible();

  await signOut(page, locale);
}

/** Opens the invite link as a new person and joins; they land in the workspace they were given. */
async function joinAsNewPerson(page: Page, locale: "en" | "ar", memberEmail: string, second: string) {
  const c = COPY[locale];
  await page.goto(linkIn(await emailTo(memberEmail, "invite")));
  await page.getByLabel(c.yourName).fill("Test Member");
  await page.getByLabel(c.password, { exact: true }).fill(PASSWORD);
  await page.getByLabel(c.confirm).fill(PASSWORD);
  await page.getByRole("button", { name: c.join }).click();
  await expect(page).toHaveURL(/\/w\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { level: 1, name: second })).toBeVisible();

  // A member: no adding workspaces, and no admin pages.
  await openWorkspaceMenu(page, locale);
  await expect(page.getByRole("menuitem", { name: MENU_LABELS[locale].add })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await openUserMenu(page, locale);
  await expect(page.getByRole("menuitem", { name: c.members })).toHaveCount(0);
  await page.keyboard.press("Escape");
}

const START = {
  en: { card: "Start your own account", open: "Start your account", submit: "Start account" },
  ar: { card: "ابدأ حسابك الخاص", open: "ابدأ حسابك", submit: "بدء الحساب" },
} as const;

/** From the profile, someone who owns no account starts their own and lands in its first workspace. */
async function startOwnAccount(page: Page, locale: "en" | "ar", business: string) {
  const s = START[locale];
  const l = LABELS[locale];
  await page.goto("/settings/profile");
  await expect(page.getByRole("heading", { level: 2, name: s.card })).toBeVisible();
  await page.getByRole("button", { name: s.open }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel(l.business).fill(business);
  await dialog.getByRole("combobox", { name: l.country }).click();
  await page.getByRole("option", { name: l.egypt }).click();
  await dialog.getByRole("button", { name: s.submit }).click();
  await expect(page).toHaveURL(/\/w\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { level: 1, name: business })).toBeVisible();
}

test.describe("members and workspaces (docs/features/customer-accounts/members-and-workspaces.md)", () => {
  test("someone who joined by invite starts their own account, and moves between the two", async ({ page }, testInfo) => {
    const member = uniqueEmail(testInfo, "member");
    await signUpAndVerify(page, uniqueEmail(testInfo, "owner"), "Test Business 50");
    await inviteToSecondWorkspace(page, "en", "Test Business 51", member);
    await joinAsNewPerson(page, "en", member, "Test Business 51");

    await startOwnAccount(page, "en", "Test Business 52");

    // The workspace menu moves between the two accounts; the shared one is named by its owner.
    await openWorkspaceMenu(page);
    await expect(page.getByRole("menu").getByText("Your account")).toBeVisible();
    await expect(page.getByRole("menu").getByText("Shared by Test Owner")).toBeVisible();
    await page.getByRole("menuitem", { name: "Test Business 51" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Test Business 51" })).toBeVisible();
    // Only what they were given in the shared account.
    await openWorkspaceMenu(page);
    await expect(page.getByRole("menuitem", { name: "Test Business 50" })).toHaveCount(0);
    await page.keyboard.press("Escape");

    // The profile lists both, opens either, and no longer offers to start one.
    await page.goto("/settings/profile");
    await expect(page.getByRole("heading", { level: 2, name: START.en.card })).toHaveCount(0);
    await expect(page.getByText("Shared by Test Owner")).toBeVisible();
    await page.getByRole("link", { name: "Open Test Business 52" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Test Business 52" })).toBeVisible();
  });

  test("in Arabic: starting your own account after joining another", async ({ page }, testInfo) => {
    await useArabic(page);
    const member = uniqueEmail(testInfo, "member");
    await signUpAndVerify(page, uniqueEmail(testInfo, "owner"), "Test Business 53", "ar");
    await inviteToSecondWorkspace(page, "ar", "Test Business 54", member);
    await joinAsNewPerson(page, "ar", member, "Test Business 54");
    await startOwnAccount(page, "ar", "Test Business 55");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  });

  test("an owner invites someone to one workspace; they join and see only that one", async ({ page }, testInfo) => {
    const owner = uniqueEmail(testInfo, "owner");
    const member = uniqueEmail(testInfo, "member");
    await signUpAndVerify(page, owner, "Test Business 5");
    await inviteToSecondWorkspace(page, "en", "Test Business 6", member);
    await joinAsNewPerson(page, "en", member, "Test Business 6");

    // The link is single use.
    await signOut(page);
    await page.goto(linkIn(await emailTo(member, "invite")));
    await expect(page.getByRole("heading", { name: "This invite doesn't work anymore" })).toBeVisible();
  });

  test("the owner makes a member an admin: they manage members and open every workspace, but have no Account page", async ({ page }, testInfo) => {
    const owner = uniqueEmail(testInfo, "owner");
    const member = uniqueEmail(testInfo, "member");
    await signUpAndVerify(page, owner, "Test Business 14");
    await inviteToSecondWorkspace(page, "en", "Test Business 15", member);
    await joinAsNewPerson(page, "en", member, "Test Business 15");
    await signOut(page);

    await page.goto("/sign-in");
    await signIn(page, owner);
    await goFromMenu(page, "Members");
    const row = page.getByRole("row").filter({ hasText: member });
    await row.getByRole("button", { name: "Make Test Member an admin" }).click();
    await expect(row.getByText("Admin", { exact: true })).toBeVisible();
    await expect(row.getByText("Every workspace")).toBeVisible();
    expect((await emailTo(member, "role_changed")).subject).toBe("You now help manage an Orvistra account");
    await signOut(page);

    await page.goto("/sign-in");
    await signIn(page, member);
    // An admin: adds workspaces to the account, but its settings stay the owner's.
    await openWorkspaceMenu(page);
    await expect(page.getByRole("menuitem", { name: "Add workspace" })).toBeVisible();
    await page.keyboard.press("Escape");
    await openUserMenu(page);
    await expect(page.getByRole("menuitem", { name: "Account settings" })).toHaveCount(0);
    await page.keyboard.press("Escape");
    await goFromMenu(page, "Members");
    await expect(page.getByRole("heading", { level: 1, name: "Members" })).toBeVisible();
  });

  test("deleting a workspace: the member who had only it is told, and sees no workspace", async ({ page }, testInfo) => {
    const owner = uniqueEmail(testInfo, "owner");
    const member = uniqueEmail(testInfo, "member");
    await signUpAndVerify(page, owner, "Test Business 12");
    await inviteToSecondWorkspace(page, "en", "Test Business 13", member);
    await joinAsNewPerson(page, "en", member, "Test Business 13");
    await signOut(page);

    await page.goto("/sign-in");
    await signIn(page, owner);
    await goFromMenu(page, "Workspaces");
    await page.getByRole("button", { name: "Delete Test Business 13" }).click();
    await page.getByRole("dialog").getByLabel("Your password").fill(PASSWORD);
    await page.getByRole("button", { name: "Delete workspace" }).click();
    await expect(page.getByRole("rowheader", { name: "Test Business 13" })).toHaveCount(0);
    // One workspace left: it cannot be deleted, and the page says why.
    await expect(page.getByRole("button", { name: "Delete Test Business 12" })).toHaveCount(0);
    await expect(page.getByText("An account keeps at least one workspace.")).toBeVisible();
    expect((await emailTo(member, "workspace_deleted")).subject).toBe("A workspace you used in Orvistra was deleted");

    await signOut(page);
    await page.goto("/sign-in");
    await signIn(page, member);
    await expect(page.getByRole("heading", { level: 1, name: "No workspace yet" })).toBeVisible();
  });

  test("in Arabic: inviting and joining", async ({ page }, testInfo) => {
    await useArabic(page);
    const owner = uniqueEmail(testInfo, "owner");
    const member = uniqueEmail(testInfo, "member");
    await signUpAndVerify(page, owner, "Test Business 7", "ar");
    await inviteToSecondWorkspace(page, "ar", "Test Business 8", member);
    expect((await emailTo(member, "invite")).html).toContain('dir="rtl"');
    await joinAsNewPerson(page, "ar", member, "Test Business 8");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  });
});
