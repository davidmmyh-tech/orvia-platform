import { zodResolver } from "@hookform/resolvers/zod";
import { useAppForm } from "@orvistra/api-client/form";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { queryClient } from "@/lib/api";
import { catalogQuery, shippingQuery } from "../../shared/catalog-queries";
import { moved } from "../../shared/catalog-rules";
import { type CheckoutSettings, type ShippingKind, type ShippingWay, type ShippingWayInput, saveOrderChat, saveShipping } from "../../shared/catalog.service";
import { asInput, orderChatSchema, type OrderChatValues, toOrderChatPhone, toWayInput, waySchema, type WayValues, wayValues } from "./shipping.schema";

/** The shipping page's data and forms. No markup. */

/** The shipping settings, and the catalog's for the store's languages. */
export function useShipping(workspaceId: string) {
  const shipping = useQuery(shippingQuery(workspaceId));
  const catalog = useQuery(catalogQuery(workspaceId));
  return { shipping, catalog };
}

/** Which way's form is open: one saved (its place in the list), or a new one of a kind. */
export type OpenWay = { at: number } | { kind: ShippingKind } | null;

/**
 * The store's ways, saved whole on every change: one opened at a time in its form, removing and
 * moving saved at once.
 */
export function useWays(workspaceId: string, settings: CheckoutSettings) {
  const [open, setOpen] = useState<OpenWay>(null);
  const saved = (next: CheckoutSettings) => queryClient.setQueryData(shippingQuery(workspaceId).queryKey, next);
  const list = settings.ways.map(asInput);
  const send = (ways: ShippingWayInput[]) => saveShipping(workspaceId, ways);
  const save = useMutation({
    mutationFn: (way: ShippingWayInput) => send(open && "at" in open ? list.map((each, at) => (at === open.at ? way : each)) : [...list, way]),
    onSuccess: (next) => {
      saved(next);
      setOpen(null);
    },
  });
  const remove = useMutation({ mutationFn: (at: number) => send(list.filter((_, index) => index !== at)), onSuccess: saved });
  const order = useMutation({ mutationFn: ({ at, by }: { at: number; by: -1 | 1 }) => send(moved(list, at, by)), onSuccess: saved });
  return { open, setOpen, save, remove, order, busy: save.isPending || remove.isPending || order.isPending };
}

/** One way's form. The API's refusal of the list is shown on the form's line (ChangeError): its fields are checked here first. */
export function useWayForm(way: ShippingWay | undefined, kind: ShippingKind, minorUnits: number, onDone: (way: ShippingWayInput) => void) {
  const form = useAppForm<WayValues>({ resolver: zodResolver(waySchema(minorUnits)), defaultValues: wayValues(way, minorUnits, kind) });
  return { form, submit: form.handleSubmit((values) => onDone(toWayInput(values, minorUnits))) };
}

export function useOrderChatForm(workspaceId: string, settings: CheckoutSettings, onSaved: () => void) {
  const form = useAppForm<OrderChatValues>({ resolver: zodResolver(orderChatSchema(settings.country ?? "")), defaultValues: { phone: settings.orderChatPhone ?? "" } });
  const save = useMutation({
    mutationFn: (values: OrderChatValues) => saveOrderChat(workspaceId, toOrderChatPhone(values)),
    onSuccess: (next) => {
      queryClient.setQueryData(shippingQuery(workspaceId).queryKey, next);
      onSaved();
    },
    onError: (error) => form.setServerErrors(error),
  });
  return { form, submit: form.handleSubmit((values) => save.mutate(values)), pending: save.isPending, error: save.error };
}
