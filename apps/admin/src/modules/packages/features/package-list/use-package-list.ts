import { useMutation, useQuery } from "@tanstack/react-query";
import { queryClient } from "@/lib/api";
import { packagesQuery } from "../../shared/packages-queries";
import { type Package, reorderPackages } from "../../shared/packages.service";

/** The packages in order. Moving one is optimistic: it moves at once and goes back on refusal. */
export function usePackageList() {
  const packages = useQuery(packagesQuery);
  const reorder = useMutation({
    mutationFn: reorderPackages,
    onMutate: async (ids: string[]) => {
      await queryClient.cancelQueries({ queryKey: packagesQuery.queryKey });
      const previous = queryClient.getQueryData(packagesQuery.queryKey);
      queryClient.setQueryData(packagesQuery.queryKey, (list) =>
        list
          ? ids
              .map((id) => list.find((p) => p.id === id))
              .filter((p): p is Package => p !== undefined)
          : list,
      );
      return { previous };
    },
    onError: (_error, _ids, context) =>
      queryClient.setQueryData(packagesQuery.queryKey, context?.previous),
    onSuccess: (list) => queryClient.setQueryData(packagesQuery.queryKey, list),
  });

  const move = (index: number, by: -1 | 1) => {
    const list = packages.data ?? [];
    const target = index + by;
    if (target < 0 || target >= list.length) return;
    const ids = list.map((p) => p.id);
    [ids[index], ids[target]] = [ids[target]!, ids[index]!];
    reorder.mutate(ids);
  };

  return { packages, move, moving: reorder.isPending, moveError: reorder.error };
}
