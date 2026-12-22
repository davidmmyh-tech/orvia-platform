import { useQuery } from "@tanstack/react-query";
import { pagesQuery } from "../../shared/pages-queries";

/** The store's custom pages, for the menu's order: those in the menu join its rows. No markup. */
export function useMenuPages(workspaceId: string) {
  return useQuery(pagesQuery(workspaceId));
}
