import { FormError } from "@orvistra/ui/app/form-field";
import { Button } from "@orvistra/ui/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@orvistra/ui/ui/dialog";
import { Input } from "@orvistra/ui/ui/input";
import { useWatch } from "react-hook-form";
import { useT } from "@/lib/i18n";
import { AddressFields } from "../../shared/address-fields";
import { ORDER_QUANTITY_MAX } from "../../shared/order-form.schema";
import type { MerchantOrder } from "../../shared/orders.service";
import type { EditOrderValues } from "./edit-order.schema";
import { useEditOrder } from "./use-edit-order";

/** Changing an order before it ships (commerce/orders.md, Editing). UI only; see useEditOrder. */
export function EditOrderDialog({ workspaceId, order, country, label, open, onOpenChange }: { workspaceId: string; order: MerchantOrder; country: string; label: (line: MerchantOrder["lines"][number]) => string; open: boolean; onOpenChange: (open: boolean) => void }) {
  const { t } = useT();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("orders.edit.title", { reference: order.reference })}</DialogTitle>
          <DialogDescription>{t("orders.edit.intro")}</DialogDescription>
        </DialogHeader>
        {open && <EditOrderForm workspaceId={workspaceId} order={order} country={country} label={label} onDone={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  );
}

function EditOrderForm({ workspaceId, order, country, label, onDone }: { workspaceId: string; order: MerchantOrder; country: string; label: (line: MerchantOrder["lines"][number]) => string; onDone: () => void }) {
  const { t } = useT();
  const { form, submit, pending } = useEditOrder(workspaceId, order, country, label, onDone);
  const { errors } = form.formState;
  const lines = useWatch({ control: form.control, name: "lines" });
  return (
    <form className="space-y-5" onSubmit={submit} noValidate>
      <ul className="divide-y divide-border rounded-md border border-border">
        {lines.map((line, at) => (
          <li key={line.id} className="flex items-center gap-3 p-3">
            <span className={line.quantity === 0 ? "min-w-0 flex-1 text-muted-foreground line-through" : "min-w-0 flex-1"}>{line.label}</span>
            <Input
              aria-label={t("orders.edit.quantity", { item: line.label })}
              type="number"
              inputMode="numeric"
              min={0}
              max={ORDER_QUANTITY_MAX}
              className="w-20 tabular-nums"
              value={line.quantity}
              onChange={(event) => form.setValue(`lines.${at}.quantity`, Math.max(0, Math.min(ORDER_QUANTITY_MAX, Number(event.target.value) || 0)))}
            />
          </li>
        ))}
      </ul>
      <FormError error={errors.lines?.root ?? errors.lines} />
      {order.way.kind === "delivery" && (
        <fieldset className="space-y-3">
          <legend className="text-sm font-medium">{t("orders.edit.address")}</legend>
          <AddressFields<EditOrderValues> country={country} control={form.control} register={form.register} errors={errors.address} idPrefix="edit-address" />
        </fieldset>
      )}
      <FormError error={errors.root} />
      <DialogFooter>
        <Button type="button" variant="outline" disabled={pending} onClick={onDone}>
          {t("common.cancel")}
        </Button>
        <Button type="submit" loading={pending}>
          {t("orders.edit.save")}
        </Button>
      </DialogFooter>
    </form>
  );
}
