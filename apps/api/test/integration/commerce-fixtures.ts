import { randomUUID } from "node:crypto";
import { EGYPT_GOVERNORATES } from "@orvistra/templates";
import type { accountsFixtures } from "./accounts-fixtures";
import type { newBrowser, TestApp } from "./helpers";
import { writePolicies } from "./store-fixtures";

type Browser = Awaited<ReturnType<typeof newBrowser>>;

/** What every store test shares (docs/features/commerce/checkout.md): fake people, places and prices. */
export const STOREFRONT_KEY = "test-storefront-internal-key-current-not-real";
const STARTER = { users: { unlimited: false, max: 3 }, workspaces: { unlimited: false, max: 2 }, aiCredits: { unlimited: false, max: 500 }, storageMb: { unlimited: false, max: 1024 } };
const FACTS = { languages: ["en", "ar"], defaultLanguage: "en" };
export const text = (en: string, ar = "") => ({ en, ar });
export const CAIRO = EGYPT_GOVERNORATES.find((place) => place.key === "CAI")!;
export const ALEX = EGYPT_GOVERNORATES.find((place) => place.key === "ALX")!;
export const SHOPPER = { name: "Test Shopper", phone: "010 1234 5678", email: "Shopper-1@example.test" };
export const ADDRESS = { governorate: "CAI", area: CAIRO.areas[0]!.key, line: "5 Test Street, floor 2" };

/** A store that sells: published, priced in EGP, with products, ways and a shopper's calls. */
export function commerceFixtures(t: () => TestApp, fx: ReturnType<typeof accountsFixtures>, admin: () => Browser) {
  /** A subscribed account whose first workspace has a published store selling in EGP. */
  async function live(email = "owner-1@example.test", slug = "test-store-1") {
    const a = await fx.account(email, ["Test Business 1"]);
    const now = t().clock.now();
    const pkg = await t().prisma.package.create({
      data: {
        key: `starter-${slug}`,
        status: "active",
        sortOrder: 1,
        card: {},
        createdAt: now,
        publishedAt: now,
        versions: { create: { version: 1, name: { en: "Test Starter", ar: "باقة الاختبار" }, description: { en: "A test package.", ar: "باقة اختبار." }, limits: STARTER, createdAt: now, prices: { create: [{ period: "month_1", amount: 34900, currency: "EGP" }] } } },
      },
    });
    await a.browser.post(`/v1/accounts/${a.accountId}/subscription`, { packageId: pkg.id, period: "month_1", startKey: randomUUID() }).expect(201);
    const workspaceId = a.workspaces[0]!.id;
    const storeId = (await a.browser.put(`/v1/workspaces/${workspaceId}/store`, { ...FACTS, slug }).expect(200)).body.data.id as string;
    await admin().put(`/v1/admin/customer-accounts/${a.accountId}/websites/${workspaceId}`, { given: true, reason: "Testing a store before launch" }).expect(200);
    await writePolicies(t().prisma, storeId);
    await a.browser.post(`/v1/workspaces/${workspaceId}/store/publish`, {}).expect(200);
    const base = `/v1/workspaces/${workspaceId}/catalog`;
    return { ...a, workspaceId, storeId, base };
  }
  type Live = Awaited<ReturnType<typeof live>>;

  async function product(s: Live, title: string, more: { price?: number; stock?: number; fields?: object[] } = {}) {
    const made = (await s.browser.post(`${s.base}/products`, { title: text(title) }).expect(201)).body.data;
    const at = `${s.base}/products/${made.id as string}`;
    await s.browser.patch(`${at}/variants/${made.variants[0].id as string}`, { price: more.price ?? 10000, stock: more.stock ?? 5 }).expect(200);
    const fields = more.fields ? (await s.browser.put(`${at}/buyer-fields`, { fields: more.fields }).expect(200)).body.data.buyerFields : [];
    await s.browser.post(`${at}/publish`).expect(200);
    return { id: made.id as string, at, variantId: made.variants[0].id as string, fields: fields as Array<{ id: string }> };
  }

  async function ways(s: Live, list: object[] = [{ kind: "delivery", name: text("Courier", "مندوب"), price: 5000, freeOver: 50000, deliveryTime: text("2 to 4 days") }]) {
    return (await s.browser.put(`${s.base}/shipping`, { ways: list }).expect(200)).body.data.ways as Array<{ id: string; kind: string }>;
  }

  const storefront = (method: "get" | "post" | "patch" | "put" | "delete", path: string, storeId: string, ip: string | null) => {
    const call = t().http()[method](`/v1/storefront${path}`).set("x-orvistra-internal-key", STOREFRONT_KEY).set("x-orvistra-store-id", storeId);
    return ip ? call.set("x-orvistra-shopper-ip", ip) : call;
  };
  /** With the visitor's source, as the sites app forwards it from their cookie. */
  const cameBy = <T extends { set(name: string, value: string): T }>(call: T, touch?: string): T => (touch ? call.set("x-orvistra-touch", touch) : call);
  const shop = (storeId: string, ip = "203.0.113.7") => ({
    cart: (token?: string, query = "") => {
      const call = storefront("get", `/cart${query}`, storeId, ip);
      return token ? call.set("x-orvistra-cart", token) : call;
    },
    add: (token: string | undefined, body: object, touch?: string) => {
      const call = cameBy(storefront("post", "/cart/lines", storeId, ip), touch).send(body);
      return token ? call.set("x-orvistra-cart", token) : call;
    },
    change: (token: string, lineId: string, quantity: number) => storefront("patch", `/cart/lines/${lineId}`, storeId, ip).set("x-orvistra-cart", token).send({ quantity }),
    place: (token: string | undefined, body: object, touch?: string) => {
      const call = cameBy(storefront("post", "/orders", storeId, ip), touch).send(body);
      return token ? call.set("x-orvistra-cart", token) : call;
    },
    order: (reference: string, token: string) => storefront("get", `/orders/${reference}`, storeId, null).query({ token }),
    visit: (body: object, touch?: string) => cameBy(storefront("post", "/visits", storeId, ip), touch).send(body),
    missed: (words: string) => storefront("post", "/missed-searches", storeId, ip).send({ words }),
    code: (token: string, code: string) => storefront("put", "/cart/code", storeId, ip).set("x-orvistra-cart", token).send({ code }),
    uncode: (token: string) => storefront("delete", "/cart/code", storeId, ip).set("x-orvistra-cart", token),
  });
  const placing = (way: string, expectedTotal: number, more: object = {}) => ({ key: randomUUID().replaceAll("-", ""), way, expectedTotal, shopper: SHOPPER, address: ADDRESS, channel: "website", language: "en", ...more });

  return { live, product, ways, shop, placing };
}
export type Live = Awaited<ReturnType<ReturnType<typeof commerceFixtures>["live"]>>;
