/**
 * The demo stores (docs/features/sites/demo.md): one sample store drawn in each template, at
 * `demo.<stores domain>/<template>/…`, so anyone can look at a template before having a store.
 * Pure: no settings, no lookups. Every page can be looked at and followed; nothing acts.
 */
import { DEFAULT_TEMPLATE, isPrivateTemplate, isTemplateKey, LANGUAGES, splitLanguage, type Language, type TemplateKey } from "@orvistra/templates";

/** The first label of the demo host. The API reserves it, so no store can take it as its slug. */
export const DEMO_LABEL = "demo";
/** The sample store's languages: its default one at the root of each template's address. */
export const DEMO_LANGUAGE: Language = "en";
export const DEMO_LANGUAGES: Language[] = [...LANGUAGES];
/** The store id a demo page is read with: never an id the API has, and never sent to it (`isDemoStore`). */
export const demoStoreId = (template: TemplateKey): string => `demo:${template}`;
export const isDemoStore = (storeId: string): boolean => storeId.startsWith("demo:");

/** A template with a public sample store: every one but those made for one merchant (sites/custom-designs.md), whose look nobody else sees. */
export const isDemoTemplate = (key: string): key is TemplateKey => isTemplateKey(key) && !isPrivateTemplate(key);
export const demoTemplateOf = (storeId: string): TemplateKey | null => {
  const key = storeId.slice("demo:".length);
  return isDemoStore(storeId) && isDemoTemplate(key) ? key : null;
};

/** True for `demo.<stores domain>`, whatever the port. */
export function isDemoHost(host: string | null | undefined, storesDomain: string): boolean {
  if (!host) return false;
  return host.toLowerCase().replace(/:\d+$/, "") === `${DEMO_LABEL}.${storesDomain.toLowerCase()}`;
}

/** Where a product's form posts in the demo: answered by going to the sample cart, nothing added (`demoCartAction`). */
export const DEMO_CART_ACTION = "/api/cart";

export type DemoRequest =
  /** The demo's root: the first template. */
  | { kind: "root" }
  | { kind: "template"; template: TemplateKey; rest: string }
  /** A product's form sent: the sample cart is shown in the page's language, and nothing is added. */
  | { kind: "add"; template: TemplateKey; language: Language }
  | { kind: "unknown" };

/** What a path on the demo host asks for: `/<template>/…`, or a product's form under it (`/<template>[/<lang>]/api/cart`). */
export function demoRequest(pathname: string): DemoRequest {
  if (pathname === "/" || pathname === "") return { kind: "root" };
  const [, template = "", ...rest] = pathname.split("/");
  if (!isDemoTemplate(template)) return { kind: "unknown" };
  const tail = rest.length > 0 ? `/${rest.join("/")}` : "";
  const asked = splitLanguage(tail);
  if (asked.rest === DEMO_CART_ACTION) return { kind: "add", template, language: asked.language ?? DEMO_LANGUAGE };
  return { kind: "template", template, rest: tail };
}

/** Where a demo page lives inside the app. */
export const demoPath = (template: TemplateKey, rest: string): string => `/demo/${template}${rest}`;
/** The demo's root leads to the first template. */
export const DEMO_HOME = `/${DEFAULT_TEMPLATE}`;

/** What every answer on the demo host says: never indexed, and shown in any frame (it has nothing to act on). */
export const DEMO_HEADERS: Readonly<Record<string, string>> = {
  "x-robots-tag": "noindex, nofollow",
  "content-security-policy": "frame-ancestors *",
};
