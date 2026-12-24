import { zodResolver } from "@hookform/resolvers/zod";
import { useAppForm } from "@orvistra/api-client/form";
import { queryOptions, useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { queryClient } from "@/lib/api";
import {
  checkDomain,
  connectDomain,
  getOwnDomain,
  type OwnDomain,
  removeDomain,
} from "../../shared/own-domain.service";
import { storeKey } from "../../shared/site-queries";
import { domainSchema, type DomainValues, isWaiting, refusalOf } from "./own-domain.schema";

/** The own domain card's data and actions (sites/own-domains.md). No markup. */

/** While a domain is on its way: the API looks at it by itself, the card only reads. */
const READ_AGAIN_MS = 30_000;

const ownDomainQuery = (workspaceId: string) =>
  queryOptions({
    queryKey: [...storeKey(workspaceId), "domain"] as const,
    queryFn: ({ signal }) => getOwnDomain(workspaceId, signal),
    refetchInterval: (query) => (isWaiting(query.state.data?.domain) ? READ_AGAIN_MS : false),
  });

/** The answer is the new state; the store's own address may have changed with it. */
function keep(workspaceId: string, answer: OwnDomain) {
  queryClient.setQueryData(ownDomainQuery(workspaceId).queryKey, answer);
  void queryClient.invalidateQueries({ queryKey: storeKey(workspaceId), exact: true });
}

export const useOwnDomain = (workspaceId: string) => useQuery(ownDomainQuery(workspaceId));

export function useConnectDomain(workspaceId: string) {
  const form = useAppForm<DomainValues>({
    resolver: zodResolver(domainSchema),
    defaultValues: { hostname: "" },
  });
  const connect = useMutation({
    mutationFn: ({ hostname }: DomainValues) => connectDomain(workspaceId, hostname),
    onSuccess: (answer) => keep(workspaceId, answer),
    onError: (error) => {
      const refusal = refusalOf(error);
      if (refusal) form.setError("hostname", { message: `domain.refused.${refusal}` });
      else form.setServerErrors(error, { fields: { own_domain_taken: "hostname" } });
    },
  });
  return {
    form,
    submit: form.handleSubmit((values) => connect.mutate(values)),
    pending: connect.isPending,
  };
}

export const useCheckDomain = (workspaceId: string) =>
  useMutation({
    mutationFn: () => checkDomain(workspaceId),
    onSuccess: (answer) => keep(workspaceId, answer),
  });

/** Takes visitors away from an address people may know, so it is confirmed and waits for the API. */
export const useRemoveDomain = (workspaceId: string) =>
  useMutation({
    mutationFn: () => removeDomain(workspaceId),
    onSuccess: (answer) => keep(workspaceId, answer),
  });

/** Copies one value and says how it went. */
export function useCopyValue(value: string) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setState("copied");
    } catch {
      // No clipboard here (an old browser, a page that is not secure): the person copies it themselves.
      setState("failed");
    }
  };
  return { state, copy };
}
