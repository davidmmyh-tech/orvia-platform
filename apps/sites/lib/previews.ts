import "server-only";
import { type PreviewLookup, lookupPreview } from "./preview-lookup";
import { callApi } from "./storefront-api";
import { languagesIn } from "./store-lookup";
import { UnknownHosts } from "./unknown-hosts";

const unknown = new UnknownHosts();

/**
 * Which store a preview token leads to, for the proxy (docs/features/sites/preview.md). The
 * visitor's address goes with the question, so the API limits one visitor's guesses.
 */
export const resolvePreview = (token: string, shopperIp: string | null): Promise<PreviewLookup> =>
  lookupPreview(token, {
    unknown,
    find: async (asked) => {
      const res = await callApi(`/stores/by-preview-token/${encodeURIComponent(asked)}`, { shopperIp });
      if (res.status === 404) return null;
      if (res.status === 429) return "limited";
      if (!res.ok) throw new Error(`Preview lookup answered ${String(res.status)}`);
      const { data } = (await res.json()) as { data: { id: string; language?: unknown; languages?: unknown } };
      const languages = languagesIn(data);
      if (!languages) throw new Error("Preview lookup answered no languages");
      return { id: data.id, ...languages };
    },
  });
