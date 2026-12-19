import { optimisticUpdate } from "@orvistra/api-client/query";
import { useMutation } from "@tanstack/react-query";
import { type Flag, flagListQuery } from "../../shared/flags-query";
import { setFlag } from "../../shared/flags.service";

/** The list with one flag switched, as it will be once saved. Pure. */
export function applyFlagChange(list: Flag[], key: Flag["key"], enabled: boolean): Flag[] {
  return list.map((flag) => (flag.key === key ? { ...flag, enabled } : flag));
}

/** Turns one flag on or off: shown at once, goes back if the API refuses, refetched when done. */
export function useSetFlag(flag: Flag) {
  const update = useMutation({
    mutationFn: (enabled: boolean) => setFlag(flag.key, enabled),
    ...optimisticUpdate<Flag[], boolean>({
      queryKey: flagListQuery.queryKey,
      apply: (list, enabled) => applyFlagChange(list, flag.key, enabled),
    }),
  });

  return { set: (enabled: boolean) => update.mutate(enabled), error: update.error };
}
