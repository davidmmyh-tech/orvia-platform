/**
 * A store's slug is the first label of its host, so it is a DNS label: lowercase letters, digits
 * and single hyphens between them, 63 characters at most. A slug a merchant chooses is shorter,
 * not too short to mean something, and not a name the platform keeps for itself.
 */
export const SLUG_MAX_LENGTH = 63;
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** True for any text that can be a store's host label: what a lookup accepts. */
export const isSlug = (value: string): boolean => value.length <= SLUG_MAX_LENGTH && SLUG_PATTERN.test(value);

/** The bounds of a slug a merchant chooses. */
export const SLUG_CHOICE_MIN = 3;
export const SLUG_CHOICE_MAX = 40;

/** How long a slug a store gave up stays out of other accounts' reach (plan 10, stage 2). */
export const SLUG_HOLD_DAYS = 90;

/**
 * Names no store may take: the platform's own hosts and words a visitor would trust as the
 * platform's. Stores may answer under the brand's own domain until they have one of their own
 * (deploy/README.md), so every host the server routes (`deploy/tunnel/render.sh`) is here too;
 * the spec reads that file to hold it. Staff can take back a slug that imitates a brand (plan 10, stage 4); this list is
 * only what is refused outright.
 */
export const RESERVED_SLUGS: ReadonlySet<string> = new Set([
  "www", "app", "api", "admin", "dashboard", "account", "accounts", "login", "signin", "signup", "register", "auth", "sso",
  "billing", "pay", "payment", "payments", "checkout", "cart", "order", "orders", "store", "stores", "shop", "site", "sites",
  "support", "help", "status", "docs", "blog", "mail", "email", "smtp", "ftp", "cdn", "static", "assets", "media", "files",
  "preview", "domains", "staging", "test", "dev", "demo", "internal", "root", "system", "security", "abuse", "legal", "privacy", "terms",
  "orvistra", "official", "team", "staff", "null", "undefined", "ssh", "staging-api",
]);

/**
 * A store's public address, with the scheme and port stores are served on. Those are read from
 * the preview's address (`STORES_PREVIEW_URL`), which is served by the same app on the same
 * domain: one setting says both. Null when either is not known.
 */
export function storeUrl(slug: string | null, storesDomain: string | undefined, previewBase: string | undefined): string | null {
  if (!slug || !storesDomain || !previewBase) return null;
  const { protocol, port } = new URL(previewBase);
  return `${protocol}//${slug}.${storesDomain}${port ? `:${port}` : ""}`;
}

/**
 * A template's sample store (docs/features/sites/demo.md), served by the stores app on its demo
 * host (`demo`, a reserved slug) under the template's key, in its default language. Null where
 * the stores' address is not known.
 */
export function demoUrl(template: string, storesDomain: string | undefined, previewBase: string | undefined): string | null {
  const host = storeUrl("demo", storesDomain, previewBase);
  return host ? `${host}/${template}` : null;
}

export type SlugProblem = "invalid" | "too_short" | "too_long" | "reserved";

/** Why a merchant cannot choose this slug, or null. Whether it is free is another question (`Stores`). */
export function slugProblem(value: string): SlugProblem | null {
  if (value.length < SLUG_CHOICE_MIN) return value.length > 0 && !SLUG_PATTERN.test(value) ? "invalid" : "too_short";
  if (value.length > SLUG_CHOICE_MAX) return "too_long";
  if (!SLUG_PATTERN.test(value)) return "invalid";
  return RESERVED_SLUGS.has(value) ? "reserved" : null;
}

/**
 * A slug to offer from a workspace's name: its Latin letters and digits, hyphenated. Null when
 * nothing usable is left (an Arabic name, a reserved word): the person then writes their own.
 */
export function suggestSlug(name: string): string | null {
  const slug = name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, SLUG_CHOICE_MAX)
    .replace(/-+$/, "");
  return slugProblem(slug) === null ? slug : null;
}
