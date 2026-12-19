import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { queryClient } from "@/lib/api";
import { previewLinkKey, previewLinkQuery } from "../../shared/site-queries";
import { resetPreviewLink } from "../../shared/site.service";

/** The preview card's data and actions. No markup. */

export type CopyState = "idle" | "copied" | "failed";

/** The store's preview link, and copying it. */
export function usePreviewLink(workspaceId: string) {
  const link = useQuery(previewLinkQuery(workspaceId));
  const [copy, setCopy] = useState<CopyState>("idle");
  const copyLink = async () => {
    if (!link.data) return;
    try {
      await navigator.clipboard.writeText(link.data);
      setCopy("copied");
    } catch {
      // No clipboard here (an old browser, a page that is not secure): the person copies the address themselves.
      setCopy("failed");
    }
  };
  return { link, copy, copyLink };
}

/**
 * Resetting the link: it cuts off everyone who has it, so it waits for the API (not optimistic).
 * The new link is read when the dialog closes, so its confirmation stays on screen.
 */
export function useResetPreviewLink(workspaceId: string) {
  const reset = useMutation({ mutationFn: () => resetPreviewLink(workspaceId) });
  return {
    reset: () => reset.mutate(),
    pending: reset.isPending,
    done: reset.isSuccess,
    error: reset.error,
    close: () => {
      if (reset.isSuccess) void queryClient.resetQueries({ queryKey: previewLinkKey(workspaceId) });
      reset.reset();
    },
  };
}
