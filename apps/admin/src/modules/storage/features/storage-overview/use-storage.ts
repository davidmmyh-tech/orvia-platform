import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { queryClient } from "@/lib/api";
import { retryStuckDeletions, runStorageCheck, storageQuery, storageWorkspacesQuery } from "../../shared/storage.service";

/** The storage page's data and its two actions. No markup. */
export function useStorage() {
  const [page, setPage] = useState(1);
  const numbers = useQuery(storageQuery);
  const workspaces = useQuery(storageWorkspacesQuery(page));
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["storage"] });

  // The worker runs the check: the page says it was asked for, and shows the result when read again.
  const check = useMutation({ mutationFn: (force: boolean) => runStorageCheck(force), onSettled: refresh });
  const retry = useMutation({ mutationFn: retryStuckDeletions, onSettled: refresh });

  return { page, setPage, numbers, workspaces, refresh, check, retry };
}
