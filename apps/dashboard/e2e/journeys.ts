import { expect, type Page } from "@playwright/test";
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
    country: "Country",
    egypt: "Egypt",
    create: "Create account",
    checkEmail: "Check your email",
  },
  ar: {
    name: "اسمك",
    email: "البريد الإلكتروني",
    password: "كلمة المرور",
    confirm: "تأكيد كلمة المرور",
    business: "اسم النشاط التجاري",
    country: "الدولة",
    egypt: "مصر",
    create: "إنشاء الحساب",
    checkEmail: "تحقق من بريدك",
  },
} as const;

/** Opens the dashboard in Arabic, as if the visitor chose it before. */
export async function useArabic(page: Page): Promise<void> {
  await page.addInitScript(() => window.localStorage.setItem("orvia-locale", "ar"));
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
  await page.getByRole("combobox", { name: l.country }).click();
  await page.getByRole("option", { name: l.egypt }).click();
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
  ar: { menu: "قائمتك", signOut: "تسجيل الخروج", account: "إعدادات الحساب", workspaces: "تبديل مساحة العمل", add: "إضافة مساحة عمل" },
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
