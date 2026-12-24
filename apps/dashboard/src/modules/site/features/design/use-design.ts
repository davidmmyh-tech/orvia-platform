/** A store's design requests: reading them, sending one, paying, cancelling and the one round of changes. No markup. */
import { zodResolver } from "@hookform/resolvers/zod";
import { useAppForm } from "@orvistra/api-client/form";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { designsQuery } from "../../shared/designs-queries";
import {
  askDesignChanges,
  cancelDesign,
  createDesignRequest,
  type Designs,
  type DesignRequest,
  payDesign,
  uploadDesignPicture,
} from "../../shared/designs.service";
import {
  type DesignChangesValues,
  designChangesSchema,
  type DesignRequestValues,
  designRequestSchema,
  emptyDesignRequest,
  type ReferenceValues,
  toDesignChanges,
  toDesignRequest,
} from "./design-request.schema";

export const useDesigns = (workspaceId: string) => useQuery(designsQuery(workspaceId));

/** Uploads each reference's picture in turn: null where it has none. */
const uploadPictures = async (
  workspaceId: string,
  references: ReferenceValues[],
): Promise<(string | null)[]> => {
  const ids: (string | null)[] = [];
  for (const ref of references)
    ids.push(ref.picture ? await uploadDesignPicture(workspaceId, ref.picture) : null);
  return ids;
};

/** Puts a request's new state in the list, so the page shows it at once. */
const withRequest = (designs: Designs | undefined, request: DesignRequest): Designs | undefined =>
  designs && {
    ...designs,
    requests: designs.requests.some((r) => r.id === request.id)
      ? designs.requests.map((r) => (r.id === request.id ? request : r))
      : [request, ...designs.requests],
  };

function useSetRequest(workspaceId: string) {
  const queryClient = useQueryClient();
  return async (request: DesignRequest) => {
    queryClient.setQueryData(designsQuery(workspaceId).queryKey, (designs) =>
      withRequest(designs, request),
    );
    await queryClient.invalidateQueries({ queryKey: designsQuery(workspaceId).queryKey });
  };
}

/** The request form. Pictures go up first, then the request names them. Waits for the API. */
export function useNewDesignRequest(workspaceId: string) {
  const setRequest = useSetRequest(workspaceId);
  const form = useAppForm<DesignRequestValues>({
    resolver: zodResolver(designRequestSchema),
    defaultValues: emptyDesignRequest(),
  });
  const send = useMutation({
    mutationFn: async (values: DesignRequestValues) =>
      createDesignRequest(
        workspaceId,
        toDesignRequest(values, await uploadPictures(workspaceId, values.references)),
      ),
    onSuccess: setRequest,
    onError: (error) => form.setServerErrors(error),
  });
  return {
    form,
    submit: form.handleSubmit((values) => send.mutate(values)),
    pending: send.isPending,
  };
}

/** The one round of changes. Waits for the API. */
export function useDesignChanges(workspaceId: string, requestId: string, onDone: () => void) {
  const setRequest = useSetRequest(workspaceId);
  const form = useAppForm<DesignChangesValues>({
    resolver: zodResolver(designChangesSchema),
    defaultValues: { changes: "", references: [] },
  });
  const send = useMutation({
    mutationFn: async (values: DesignChangesValues) =>
      askDesignChanges(
        workspaceId,
        requestId,
        toDesignChanges(values, await uploadPictures(workspaceId, values.references)),
      ),
    onSuccess: async (request) => {
      await setRequest(request);
      onDone();
    },
    onError: (error) => form.setServerErrors(error),
  });
  return {
    form,
    submit: form.handleSubmit((values) => send.mutate(values)),
    pending: send.isPending,
  };
}

/** Cancelling before work starts. Waits for the API. */
export function useCancelDesign(workspaceId: string, onDone: () => void) {
  const setRequest = useSetRequest(workspaceId);
  return useMutation({
    mutationFn: (requestId: string) => cancelDesign(workspaceId, requestId),
    onSuccess: async (request) => {
      await setRequest(request);
      onDone();
    },
  });
}

/**
 * Paying for an accepted design. One purchase key per attempt: a retry after a lost answer never
 * charges twice. A provider with a payment page sends the owner there; it comes back to the receipt.
 */
export function usePayDesign(workspaceId: string, requestId: string) {
  const setRequest = useSetRequest(workspaceId);
  const [purchaseKey, setPurchaseKey] = useState(() => crypto.randomUUID());
  const pay = useMutation({
    mutationFn: () => payDesign(workspaceId, requestId, purchaseKey),
    onSuccess: async (payment) => {
      if (payment.status === "pending" && payment.checkoutUrl) {
        window.location.assign(payment.checkoutUrl);
        return;
      }
      await setRequest(payment.request);
      // A failed payment can be tried again, as a new attempt.
      if (payment.status === "failed") setPurchaseKey(crypto.randomUUID());
    },
  });
  return {
    pay: () => pay.mutate(),
    pending: pay.isPending,
    error: pay.error,
    failed: pay.data?.status === "failed",
  };
}
