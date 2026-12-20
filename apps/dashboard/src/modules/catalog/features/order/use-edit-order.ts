import { zodResolver } from "@hookform/resolvers/zod";
import { useAppForm } from "@orvistra/api-client/form";
import { useMutation } from "@tanstack/react-query";
import { queryClient } from "@/lib/api";
import { ordersKey } from "../../shared/orders-queries";
import { editOrder, type MerchantOrder } from "../../shared/orders.service";
import { editOrderSchema, editOrderValues, type EditOrderValues, toEditBody } from "./edit-order.schema";

/** The edit dialog's form: saved whole, then the order is read again. No markup. */
export function useEditOrder(workspaceId: string, order: MerchantOrder, country: string, label: (line: MerchantOrder["lines"][number]) => string, onDone: () => void) {
  const form = useAppForm<EditOrderValues>({ resolver: zodResolver(editOrderSchema(country, order.way.kind === "delivery")), defaultValues: editOrderValues(order, label) });
  const save = useMutation({
    mutationFn: (values: EditOrderValues) => editOrder(workspaceId, order.id, toEditBody(values, order)),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ordersKey(workspaceId) });
      onDone();
    },
    onError: (error) => form.setServerErrors(error, { fields: { not_enough_stock: "lines" } }),
  });
  return { form, submit: form.handleSubmit((values) => save.mutate(values)), pending: save.isPending };
}
