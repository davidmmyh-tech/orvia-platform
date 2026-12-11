/** Tokens already read on this page load, by path: React may run an initializer twice in development. */
const taken = new Map<string, string>();

/**
 * Reads the token from the link's fragment (`#token=…`), then removes it from the address bar
 * and history, so it is not left on screen or shared by copying the URL. Asking again on the
 * same path gives the same token. Tokens never travel in the query string (sign-up-and-sign-in.md).
 */
export function takeLinkToken(): string | null {
  const path = window.location.pathname;
  const match = /(?:^#|&)token=([^&]+)/.exec(window.location.hash);
  if (!match) return taken.get(path) ?? null;
  const token = decodeURIComponent(match[1]!);
  taken.set(path, token);
  window.history.replaceState(window.history.state, "", path + window.location.search);
  return token;
}
