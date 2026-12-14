import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { filesQuery } from "../../shared/brand-queries";

/** The files page's data: every file of the workspace, a page at a time. No markup. */
export function useFilesPage(workspaceId: string) {
  const [page, setPage] = useState(1);
  const files = useQuery(filesQuery(workspaceId, undefined, page));
  return { page, setPage, files };
}
