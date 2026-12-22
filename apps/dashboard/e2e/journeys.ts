import { expect, type Page } from "@playwright/test";
import { API_PORT } from "./env";
import { emailTo, linkIn } from "./outbox";

export const PASSWORD = "test-owner-password-1";

/** Labels the journeys use, per language. */
export const LABELS = {
  en: {
    name: "Your name",
    email: "Email",
    password: "Password",
    confirm: "Confirm password",
    business: "Business name",
    create: "Create account",
    checkEmail: "Check your email",
  },
  ar: {
    name: "اسمك",
    email: "البريد الإلكتروني",
    password: "كلمة المرور",
    confirm: "أكّد كلمة المرور",
    business: "اسم النشاط",
    create: "اعمل الحساب",
    checkEmail: "بص على بريدك",
  },
} as const;

/** Opens the dashboard in Arabic, as if the visitor chose it before. */
export async function useArabic(page: Page): Promise<void> {
  await page.addInitScript(() => window.localStorage.setItem("orvistra-locale", "ar"));
}

/** Fills the sign-up form and waits for "check your email". */
export async function signUp(page: Page, email: string, business: string, locale: "en" | "ar" = "en"): Promise<void> {
  const l = LABELS[locale];
  await page.goto("/sign-up");
  await page.getByLabel(l.name).fill("Test Owner");
  await page.getByLabel(l.email).fill(email);
  await page.getByLabel(l.password, { exact: true }).fill(PASSWORD);
  await page.getByLabel(l.confirm).fill(PASSWORD);
  await page.getByLabel(l.business).fill(business);
  await page.getByRole("button", { name: l.create }).click();
  await expect(page.getByRole("heading", { name: l.checkEmail })).toBeVisible();
}

/** Signs up and opens the email's link: the user is signed in, in their new workspace. */
export async function signUpAndVerify(page: Page, email: string, business: string, locale: "en" | "ar" = "en"): Promise<void> {
  await signUp(page, email, business, locale);
  await page.goto(linkIn(await emailTo(email, "verify_email")));
  await expect(page).toHaveURL(/\/w\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { level: 1, name: business })).toBeVisible();
}

/** Signs in from /sign-in (English). */
export async function signIn(page: Page, email: string, password = PASSWORD): Promise<void> {
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

const MENU = {
  en: { menu: "Your menu", signOut: "Sign out", account: "Account settings", workspaces: "Switch workspace", add: "Add workspace" },
  ar: { menu: "قائمتك", signOut: "تسجيل الخروج", account: "إعدادات الحساب", workspaces: "غيّر مساحة العمل", add: "ضيف مساحة عمل" },
};

/** Opens the user menu at the foot of the side bar. */
export async function openUserMenu(page: Page, locale: "en" | "ar" = "en"): Promise<void> {
  await page.getByRole("button", { name: MENU[locale].menu }).click();
}

/** Signs out from the user menu. */
export async function signOut(page: Page, locale: "en" | "ar" = "en"): Promise<void> {
  await openUserMenu(page, locale);
  await page.getByRole("menuitem", { name: MENU[locale].signOut }).click();
  await expect(page).toHaveURL(/\/sign-in/);
}

/** Opens the top bar's workspace menu. */
export async function openWorkspaceMenu(page: Page, locale: "en" | "ar" = "en"): Promise<void> {
  await page.getByRole("button", { name: MENU[locale].workspaces }).click();
}

export const MENU_LABELS = MENU;

/** Opens a page from the user menu (Members, Workspaces, Account settings, Your profile). */
export async function goFromMenu(page: Page, item: string, locale: "en" | "ar" = "en"): Promise<void> {
  await openUserMenu(page, locale);
  await page.getByRole("menuitem", { name: item }).click();
}

/**
 * Prepares the open workspace (docs/features/workspace-brief.md) through the API, as the signed-in
 * owner: the four required sections, so campaigns can start. The preparation screen itself is
 * brief.spec.ts's subject.
 */
export async function prepareWorkspace(page: Page): Promise<void> {
  const workspaceId = /\/w\/([0-9a-f-]{36})/.exec(page.url())![1]!;
  const refused = await page.evaluate(
    async ({ brief }) => {
      await fetch(new URL("/v1/csrf", brief), { credentials: "include" });
      const token = decodeURIComponent(/(?:^|; )orvistra_csrf=([^;]+)/.exec(document.cookie)?.[1] ?? "");
      const send = async (method: string, path: string, body: object) => {
        const response = await fetch(`${brief}${path}`, {
          method,
          credentials: "include",
          headers: { "content-type": "application/json", "x-csrf-token": token },
          body: JSON.stringify(body),
        });
        return response.ok ? [] : [`${method} ${path}: ${response.status}`];
      };
      return [
        ...(await send("PUT", "/business", { offer: "Handmade leather bags", category: "handmade", sellsVia: ["social_pages"], customersIn: "Cairo" })),
        ...(await send("PUT", "/audience", { who: "Gift buyers", why: "A gift that lasts", language: "both", dialect: "egyptian" })),
        ...(await send("PUT", "/voice", { tones: ["warm", "premium"], wordsToUse: [], wordsToAvoid: [], emoji: "few", sample: null })),
        ...(await send("POST", "/products", { name: "Classic tote", description: "A large leather tote", difference: "Stitched by hand", isKey: true })),
      ];
    },
    { brief: `http://localhost:${API_PORT}/v1/workspaces/${workspaceId}/brief` },
  );
  expect(refused).toEqual([]);
}

const CAMPAIGN = {
  en: { nav: "Campaigns", open: "New campaign", goal: "The goal", submit: "Start campaign" },
  ar: { nav: "الحملات", open: "حملة جديدة", goal: "الهدف", submit: "ابدأ الحملة" },
};

/** Prepares the open workspace and starts a campaign from `goal`: the campaign's page is open, its chat empty. */
export async function startCampaign(page: Page, goal: string, locale: "en" | "ar" = "en"): Promise<void> {
  const labels = CAMPAIGN[locale];
  await prepareWorkspace(page);
  await page.getByRole("link", { name: labels.nav, exact: true }).click();
  await page.getByRole("button", { name: labels.open }).click();
  await page.getByRole("dialog").getByLabel(labels.goal).fill(goal);
  await page.getByRole("dialog").getByRole("button", { name: labels.submit }).click();
  await expect(page).toHaveURL(/\/campaigns\/[0-9a-f-]{36}$/);
}

/** From a campaign's page to its chat with the Team lead, where it is talked about (plan 15). */
export async function openCampaignChat(page: Page, locale: "en" | "ar" = "en"): Promise<void> {
  await page.getByRole("link", { name: locale === "en" ? "Talk about it with your Team lead" : "اتكلم عنها مع قائد الفريق" }).click();
  await expect(page).toHaveURL(/\/chat\?c=[0-9a-f-]{36}$/);
}
