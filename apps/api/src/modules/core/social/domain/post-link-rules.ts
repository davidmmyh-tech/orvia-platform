/** The store's link in a post's text (docs/features/commerce/tracked-links.md). Pure. */
import { trackedUrl } from "@orvistra/templates";

/** A store's address and the code its links in a text carry. */
export interface StoreLink {
  address: string;
  code: string;
}

const escaped = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** What ends a sentence is not the end of an address. */
const ENDING = /[.,!?:;)\]»"'،؛؟]+$/;

/**
 * The text with every address of the store in it made a tracked one, its page kept. Null when the
 * text names no address of the store. Another site's address that only contains the store's is left alone.
 */
export function trackAddresses(text: string, link: StoreLink): string | null {
  const { host, protocol } = new URL(link.address);
  const found = new RegExp(`(?<![\\w.@/-])(?:https?://)?${escaped(host)}(?![\\w:-]|\\.\\w)(?:[/?#][^\\s]*)?`, "gi");
  let any = false;
  const tracked = text.replace(found, (match) => {
    const ending = ENDING.exec(match)?.[0] ?? "";
    const address = ending ? match.slice(0, -ending.length) : match;
    any = true;
    return trackedUrl(/^https?:\/\//i.test(address) ? address : `${protocol}//${address}`, link.code) + ending;
  });
  return any ? tracked : null;
}
