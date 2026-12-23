import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { meQuery } from "@/lib/session";
import { finishOnboarding, introSeen } from "../../shared/onboarding.service";

/**
 * The onboarding page's data and actions. No markup. Whether a step is done is the API's answer in
 * `me`: it is read again whenever the workspace's own data changes (a brief section saved, a logo
 * added, the store's address saved), so the page follows without asking each feature.
 */
export function useOnboarding(accountId: string, workspaceId: string) {
  const queryClient = useQueryClient();
  const readMe = () => queryClient.refetchQueries({ queryKey: meQuery.queryKey });

  useEffect(
    () =>
      queryClient.getQueryCache().subscribe((event) => {
        const [scope, id] = event.query.queryKey as unknown[];
        if (event.type === "updated" && event.action.type === "success" && scope === "workspaces" && id === workspaceId) void readMe();
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [queryClient, workspaceId],
  );

  const intro = useMutation({
    mutationFn: () => introSeen(accountId),
    onSuccess: () => readMe(),
  });
  const finish = useMutation({
    mutationFn: () => finishOnboarding(accountId),
    // `me` must say the account is set up before the chat opens, or the page would lead back here.
    onSuccess: () => readMe(),
  });
  return { intro, finish };
}
