/**
 * The preview host and the address of a preview (docs/features/sites/preview.md). Pure: no
 * settings, no lookups. A store's draft is shown at `preview.<stores domain>/<token>/…`: one
 * fixed host, never a store's own, and the token in the address so that nothing is kept in the
 * browser and the same address works inside a frame.
 */

/** The first label of the preview host. The API reserves it, so no store can take it as its slug. */
export const PREVIEW_LABEL = "preview";

/** The shape of a token; mirrors the API's rule (apps/api/src/modules/core/sites/domain/preview-rules.ts), which still decides. */
const PREVIEW_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

/** True for `preview.<stores domain>`, whatever the port. */
export function isPreviewHost(host: string | null | undefined, storesDomain: string): boolean {
  if (!host) return false;
  return host.toLowerCase().replace(/:\d+$/, "") === `${PREVIEW_LABEL}.${storesDomain.toLowerCase()}`;
}

/** The token and the rest of the path in `/<token>/…`, or null when the first segment is no token. */
export function previewRequest(pathname: string): { token: string; rest: string } | null {
  const [, token = "", ...rest] = pathname.split("/");
  if (!PREVIEW_TOKEN_PATTERN.test(token)) return null;
  const tail = rest.join("/");
  return { token, rest: tail ? `/${tail}` : "" };
}

/** Where a preview's page lives inside the app. */
export const previewPath = (token: string, rest: string): string => `/preview/${token}${rest}`;

/**
 * What every answer on the preview host says: never indexed, never kept, and the address (which
 * holds the token) is never told to a site the page links to.
 */
/**
 * Who may show a preview inside a frame: the dashboards whose editor does (docs/features/sites/editor.md),
 * and nobody when none is set. Opening the link in a tab of its own is not framing, and always works.
 */
export const previewFraming = (editorOrigins: readonly string[]): string => `frame-ancestors ${editorOrigins.length > 0 ? editorOrigins.join(" ") : "'none'"}`;

export const PREVIEW_HEADERS: Readonly<Record<string, string>> = {
  "x-robots-tag": "noindex, nofollow, noarchive",
  "referrer-policy": "no-referrer",
  "cache-control": "no-store",
};
