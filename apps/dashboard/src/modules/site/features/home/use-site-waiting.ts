import { useQuery } from "@tanstack/react-query";
import { pagesQuery } from "../../shared/pages-queries";
import { siteFillQuery } from "../../shared/site-queries";

/**
 * What of the store's site waits for the person, for the Dashboard's "Waiting for you": a proposal
 * the Web designer made for a public store (sites/fill.md), which the owner and admins approve or
 * discard, and the pages the team wrote that are still drafts (sites/custom-pages.md; the API's
 * count, `teamDrafts`), which those who may change pages publish. Both 0 for anyone else, while
 * they load and when they do not: the site's own pages show every state. Nothing is asked while
 * `enabled` is false.
 */
export function useSiteWaiting(workspaceId: string, enabled: boolean, manages: boolean): { proposal: number; pages: number } {
  const fill = useQuery({ ...siteFillQuery(workspaceId), enabled: enabled && manages });
  const pages = useQuery({ ...pagesQuery(workspaceId), enabled });
  return {
    proposal: enabled && manages && fill.data?.proposal === "open" ? 1 : 0,
    pages: enabled && pages.data?.canEdit ? pages.data.teamDrafts : 0,
  };
}
