import { useMutation, useQuery } from "@tanstack/react-query";
import { queryClient } from "@/lib/api";
import { packageQuery, packagesQuery, storePackage } from "../../shared/packages-queries";
import {
  archivePackage,
  deletePackage,
  type Package,
  publishPackage,
  restorePackage,
} from "../../shared/packages.service";

/** Publish, archive, restore and delete. Each changes what customers can buy, so each waits for the API. No markup. */
export function usePackageStatus(pkg: Package, onDeleted: () => void) {
  const others = useQuery({
    ...packagesQuery,
    select: (list) => list.filter((p) => p.status === "active" && p.id !== pkg.id),
  });
  const publish = useMutation({
    mutationFn: () => publishPackage(pkg.id),
    onSuccess: storePackage,
  });
  const archive = useMutation({
    mutationFn: (replacementId: string | null) => archivePackage(pkg.id, replacementId),
    onSuccess: storePackage,
  });
  const restore = useMutation({
    mutationFn: () => restorePackage(pkg.id),
    onSuccess: storePackage,
  });
  const remove = useMutation({
    mutationFn: () => deletePackage(pkg.id),
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: packageQuery(pkg.id).queryKey });
      void queryClient.invalidateQueries({ queryKey: packagesQuery.queryKey });
      onDeleted();
    },
  });
  return { replacements: others.data ?? [], publish, archive, restore, remove };
}
