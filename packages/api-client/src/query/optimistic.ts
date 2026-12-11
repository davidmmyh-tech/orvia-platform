import type { MutationFunctionContext, MutationKey, QueryKey } from "@tanstack/react-query";

type Snapshot<T> = { previous: T | undefined };

/**
 * Callbacks for a quick action (a switch, a toggle, a one-click change) that shows its result at once,
 * before the API answers. Spread them into `useMutation`, with the `mutationKey` they return.
 *
 * - Before the call: stops refetches of the query and writes `apply(current, variables)` into the cache.
 * - On failure: puts back what the cache held, unless another change to the same data is still on its way
 *   (putting back would undo that one too; the refetch below settles it instead).
 * - When the last change of the batch is done: refetches the query, so the screen shows what the API has.
 *
 * For quick actions only. A form shows its result after the API answers (it can be refused field by field).
 */
export function optimisticUpdate<TQueryData, TVariables>({
  queryKey,
  apply,
}: {
  /** The query whose cached data changes, such as a list. */
  queryKey: QueryKey;
  /** The data as it will be once the change is saved. Pure: return a new value, never change `current`. */
  apply: (current: TQueryData, variables: TVariables) => TQueryData;
}) {
  const mutationKey: MutationKey = ["optimistic", ...queryKey];
  const others = (context: MutationFunctionContext) =>
    context.client.isMutating({ mutationKey }) > 1;

  return {
    mutationKey,
    onMutate: async (
      variables: TVariables,
      context: MutationFunctionContext,
    ): Promise<Snapshot<TQueryData>> => {
      await context.client.cancelQueries({ queryKey });
      const previous = context.client.getQueryData<TQueryData>(queryKey);
      if (previous !== undefined)
        context.client.setQueryData<TQueryData>(queryKey, apply(previous, variables));
      return { previous };
    },
    onError: (
      _error: unknown,
      _variables: TVariables,
      snapshot: Snapshot<TQueryData> | undefined,
      context: MutationFunctionContext,
    ) => {
      if (snapshot?.previous !== undefined && !others(context))
        context.client.setQueryData(queryKey, snapshot.previous);
    },
    onSettled: async (
      _data: unknown,
      _error: unknown,
      _variables: TVariables,
      _snapshot: Snapshot<TQueryData> | undefined,
      context: MutationFunctionContext,
    ) => {
      if (!others(context)) await context.client.invalidateQueries({ queryKey });
    },
  };
}
