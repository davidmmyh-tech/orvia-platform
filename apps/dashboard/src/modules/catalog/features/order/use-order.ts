import { useMutation, useQuery } from "@tanstack/react-query";
import { queryClient } from "@/lib/api";
import { shippingQuery } from "../../shared/catalog-queries";
import { orderQuery, ordersKey } from "../../shared/orders-queries";
import { type MoveBody, moveOrder, type PaymentStatus, setOrderCourier, setOrderNote, setOrderPayment } from "../../shared/orders.service";

/** One order's data and what can be done to it. Each change reads the order again, and the lists and counts. No markup. */
export function useOrder(workspaceId: string, orderId: string) {
  const order = useQuery(orderQuery(workspaceId, orderId));
  // The store's country, for an address the edit dialog takes.
  const settings = useQuery(shippingQuery(workspaceId));
  const changed = () => queryClient.invalidateQueries({ queryKey: ordersKey(workspaceId) });
  const move = useMutation({ mutationFn: (body: MoveBody) => moveOrder(workspaceId, orderId, body), onSettled: changed });
  const payment = useMutation({ mutationFn: (to: PaymentStatus) => setOrderPayment(workspaceId, orderId, to), onSettled: changed });
  const courier = useMutation({ mutationFn: (body: { courier: string; trackingNumber: string }) => setOrderCourier(workspaceId, orderId, body), onSuccess: changed });
  const note = useMutation({ mutationFn: (text: string) => setOrderNote(workspaceId, orderId, text), onSuccess: changed });
  return { order, country: settings.data?.country ?? "", move, payment, courier, note };
}
