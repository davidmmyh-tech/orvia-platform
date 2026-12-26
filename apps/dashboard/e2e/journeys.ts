import { runSql } from "@orvistra/testing/e2e";
import { expect, type Page } from "@playwright/test";
import { API_DIR, API_PORT, E2E_DATABASE_URL, E2E_REDIS_URL } from "./env";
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

/** Fills the sign-up form and waits for "check your email". `search`: what the landing's button carries. */
export async function signUp(page: Page, email: string, business: string, locale: "en" | "ar" = "en", search = ""): Promise<void> {
  const l = LABELS[locale];
  await page.goto(`/sign-up${search}`);
  await page.getByLabel(l.name).fill("Test Owner");
  await page.getByLabel(l.email).fill(email);
  await page.getByLabel(l.password, { exact: true }).fill(PASSWORD);
  await page.getByLabel(l.confirm).fill(PASSWORD);
  await page.getByLabel(l.business).fill(business);
  await page.getByRole("button", { name: l.create }).click();
  await expect(page.getByRole("heading", { name: l.checkEmail })).toBeVisible();
}

/** The workspace's home is open: the Team chat (its list of chats), in the business's workspace. */
export async function expectHome(page: Page, business: string): Promise<void> {
  await expect(page).toHaveURL(/\/w\/[0-9a-f-]{36}(\?.*)?$/);
  await expect(page.getByRole("complementary").filter({ has: page.getByRole("searchbox") })).toBeVisible();
  await expect(page.getByRole("banner").getByText(business, { exact: true }).first()).toBeVisible();
}

/**
 * A new account lands on its onboarding (onboarding.md). Tests of anything else end it as staff
 * would skip it, and open the workspace's home; onboarding.spec.ts takes the steps themselves.
 */
export async function skipOnboarding(page: Page): Promise<void> {
  await expect(page).toHaveURL(/\/w\/[0-9a-f-]{36}\/onboarding/);
  const workspaceId = /\/w\/([0-9a-f-]{36})/.exec(page.url())![1]!;
  runSql({ databaseUrl: E2E_DATABASE_URL, redisUrl: E2E_REDIS_URL, apiDir: API_DIR }, `UPDATE accounts SET onboarded_at = now() WHERE onboarding_workspace_id = '${workspaceId}';`);
  await page.goto(`/w/${workspaceId}`);
}

/**
 * Puts the account of the workspace open in the page on a paid plan, without the journey
 * billing.spec.ts covers: a free account is its owner alone in one workspace (free-account.md),
 * so a test that invites people or adds workspaces starts here. The page is read again.
 */
export async function onAPlan(page: Page, limits = { users: 5, workspaces: 3 }): Promise<void> {
  const workspaceId = /\/w\/([0-9a-f-]{36})/.exec(page.url())![1]!;
  const json = JSON.stringify({ users: { unlimited: false, max: limits.users }, workspaces: { unlimited: false, max: limits.workspaces }, aiCredits: { unlimited: false, max: 500 }, storageMb: { unlimited: false, max: 1024 } });
  runSql(
    { databaseUrl: E2E_DATABASE_URL, redisUrl: E2E_REDIS_URL, apiDir: API_DIR },
    `BEGIN;
INSERT INTO subscriptions (id, account_id, status, package_id, period, start_key, created_at, activated_at)
  SELECT gen_random_uuid(), account_id, 'active', '00000000-0000-4000-8000-0000000000e1', 'month_1', gen_random_uuid(), now(), now() FROM workspaces WHERE id = '${workspaceId}';
WITH paid AS (INSERT INTO payments (id, account_id, kind, purpose, package_version_id, billing_period, provider, amount, currency, status, simulated, created_at)
  SELECT gen_random_uuid(), account_id, 'charge', 'subscription_start', '00000000-0000-4000-8000-0000000000e2', 'month_1', 'simulated', 10000, 'EGP', 'succeeded', true, now() FROM workspaces WHERE id = '${workspaceId}' RETURNING id, account_id)
INSERT INTO subscription_periods (id, subscription_id, number, starts_at, ends_at, package_version_id, period, currency, amount, name, limits, rollover_enabled, includes_own_domain, payment_id)
  SELECT gen_random_uuid(), s.id, 1, now(), now() + interval '30 days', v.id, 'month_1', 'EGP', 10000, v.name, '${json}'::jsonb, false, false, paid.id
  FROM paid JOIN subscriptions s ON s.account_id = paid.account_id JOIN package_versions v ON v.id = '00000000-0000-4000-8000-0000000000e2';
COMMIT;`,
  );
  await page.reload();
}

/** Signs up and opens the email's link: the user is signed in, in their new workspace. */
export async function signUpAndVerify(page: Page, email: string, business: string, locale: "en" | "ar" = "en"): Promise<void> {
  await signUp(page, email, business, locale);
  await page.goto(linkIn(await emailTo(email, "verify_email")));
  await skipOnboarding(page);
  await expectHome(page, business);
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
  // Saved behind the page's back: the page open now (the chat, since it is the home) reads it again.
  await page.reload();
}

/**
 * Gives the workspace's store its address through the API, as the website page's set-up does (sites/store.md).
 * A campaign's landing page needs it: a plan may name the Web designer only for a store that has an address.
 */
export async function setUpStore(page: Page, slug: string): Promise<void> {
  const workspaceId = /\/w\/([0-9a-f-]{36})/.exec(page.url())![1]!;
  const status = await page.evaluate(
    async ({ store, body }) => {
      await fetch(new URL("/v1/csrf", store), { credentials: "include" });
      const token = decodeURIComponent(/(?:^|; )orvistra_csrf=([^;]+)/.exec(document.cookie)?.[1] ?? "");
      // Read first: the store's row is made at the first look.
      await fetch(store, { credentials: "include" });
      return (await fetch(store, { method: "PUT", credentials: "include", headers: { "content-type": "application/json", "x-csrf-token": token }, body: JSON.stringify(body) })).status;
    },
    { store: `http://localhost:${API_PORT}/v1/workspaces/${workspaceId}/store`, body: { slug, languages: ["en", "ar"], defaultLanguage: "en" } },
  );
  expect(status).toBe(200);
}

/** The way back from a campaign's page to the list, per language: the page is open in the test's language. */
const CAMPAIGN_BACK = { en: "All campaigns", ar: "كل الحملات" };

/**
 * Prepares the open workspace and gives it a campaign from `goal` with no plan yet, through the
 * API as the signed-in owner (`campaigns_start`): the campaign's page is open, its chat empty.
 * In the dashboard a campaign starts in the Team chat and comes with its plan (plans/17, fix 9:
 * campaigns.spec.ts takes "New campaign", chats.spec.ts confirms the card); the tests that begin
 * here need a campaign whose plan is still to be asked for, which the dashboard keeps working.
 */
export async function startCampaign(page: Page, goal: string, locale: "en" | "ar" = "en"): Promise<void> {
  await prepareWorkspace(page);
  const workspaceId = /\/w\/([0-9a-f-]{36})/.exec(page.url())![1]!;
  const started = await page.evaluate(
    async ({ campaigns, body }) => {
      await fetch(new URL("/v1/csrf", campaigns), { credentials: "include" });
      const token = decodeURIComponent(/(?:^|; )orvistra_csrf=([^;]+)/.exec(document.cookie)?.[1] ?? "");
      const response = await fetch(campaigns, { method: "POST", credentials: "include", headers: { "content-type": "application/json", "x-csrf-token": token }, body: JSON.stringify(body) });
      return { status: response.status, id: response.ok ? ((await response.json()) as { data: { id: string } }).data.id : null };
    },
    { campaigns: `http://localhost:${API_PORT}/v1/workspaces/${workspaceId}/campaigns`, body: { goal } },
  );
  expect(started.status).toBe(201);
  await page.goto(`/w/${workspaceId}/campaigns/${started.id!}`);
  await expect(page).toHaveURL(/\/campaigns\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("link", { name: CAMPAIGN_BACK[locale] })).toBeVisible();
}

/** From a campaign's page to its Team chat, where it is talked about (plan 15). */
export async function openCampaignChat(page: Page, locale: "en" | "ar" = "en"): Promise<void> {
  await page.getByRole("link", { name: locale === "en" ? "Talk about it in the Team chat" : "اتكلم عنها في شات الفريق" }).click();
  await expect(page).toHaveURL(/\/w\/[0-9a-f-]{36}\?c=[0-9a-f-]{36}$/);
}
