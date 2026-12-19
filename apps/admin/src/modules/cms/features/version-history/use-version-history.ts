import type { ContentKey } from "@orvistra/content/schemas";
import { useMutation, useQuery } from "@tanstack/react-query";
import { afterPublish, versionsQuery } from "../../shared/cms-queries";
import { rollbackEntry } from "../../shared/cms.service";

/** An entry's published versions, and publishing an older one again. No markup. */
export function useVersionHistory(entryKey: ContentKey) {
  const versions = useQuery(versionsQuery(entryKey));
  const rollback = useMutation({
    mutationFn: (version: number) => rollbackEntry(entryKey, version),
    onSuccess: (result) => afterPublish(entryKey, result),
  });

  return {
    versions,
    rollback: (version: number, options?: { onSuccess?: () => void }) => rollback.mutate(version, options),
    rollingBack: rollback.isPending,
    error: rollback.error,
    resetError: rollback.reset,
  };
}
