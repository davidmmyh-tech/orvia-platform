/** Tracked links' rules (docs/features/commerce/tracked-links.md): a link's code and what makes it one of a kind. Pure. */
import { LINK_CODE_LENGTH } from "@orvistra/templates";

const LETTERS = "abcdefghijklmnopqrstuvwxyz234567";

/** A code from random bytes, one letter each: 32 letters, so none is favoured. */
export const linkCodeOf = (bytes: Uint8Array): string => [...bytes.slice(0, LINK_CODE_LENGTH)].map((byte) => LETTERS[byte % LETTERS.length]).join("");

/** What makes a link one of a kind in its store: asked for twice, it is the same link. */
export const linkKeyOf = (link: { channel: string; campaignId: string | null; postId: string | null }): string => [link.channel, link.campaignId ?? "-", link.postId ?? "-"].join(":");
