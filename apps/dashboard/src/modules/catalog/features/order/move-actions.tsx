import { errorKeyOf } from "@orvistra/api-client/form";
import { TextField } from "@orvistra/ui/app/form-field";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@orvistra/ui/ui/dialog";
import type { UseMutationResult } from "@tanstack/react-query";
import { useState } from "react";
import { useT } from "@/lib/i18n";
import type { MerchantOrder, MoveBody, OrderStatus } from "../../shared/orders.service";

type Move = UseMutationResult<void, Error, MoveBody>;
/** A status an order can move to: every one but where it starts. */
// An order only ever moves on: never back to "received", and never into waiting for its payment, which only the store's checkout starts.
type MoveTo = Exclude<OrderStatus, "received" | "awaiting_payment">;
/** What a move asks first: nothing, a confirmation, the courier, or whether stock comes back. */
const ASKS: Partial<Record<OrderStatus, "confirm" | "ship" | "restock">> = { cancelled: "confirm", declined: "confirm", shipped: "ship", refused_at_delivery: "restock", returned: "restock" };
const MAIN: ReadonlySet<OrderStatus> = new Set(["approved", "shipped", "delivered"]);

/**
 * The order's next moves, as the API lists them (`next`): the way forward first, the ways out after.
 * A failure is said above the buttons, in a place kept for it. UI only.
 */
export function MoveActions({ order, move }: { order: MerchantOrder; move: Move }) {
  const { t } = useT();
  const [asking, setAsking] = useState<MoveTo | null>(null);
  const next = order.next as MoveTo[];
  if (next.length === 0) return null;
  const run = (body: MoveBody) => move.mutate(body, { onSuccess: () => setAsking(null) });
  const press = (to: MoveTo) => (ASKS[to] ? setAsking(to) : run({ to }));
  const ask = asking ? ASKS[asking] : undefined;
  return (
    <div className="space-y-3">
      {move.isError && !asking && (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{t(errorKeyOf(move.error))}</AlertDescription>
        </Alert>
      )}
      <div className="flex flex-wrap gap-2">
        {next.map((to) => (
          <Button key={to} variant={MAIN.has(to) ? "default" : "outline"} size="sm" loading={move.isPending && move.variables?.to === to && !asking} disabled={move.isPending} onClick={() => press(to)}>
            {t(`orders.move.${to}`)}
          </Button>
        ))}
      </div>

      <Dialog open={asking !== null} onOpenChange={(open) => !open && !move.isPending && setAsking(null)}>
        <DialogContent>
          {asking && ask === "confirm" && (
            <>
              <DialogHeader>
                <DialogTitle>{t("orders.move.confirm.title", { action: t(`orders.move.${asking}`) })}</DialogTitle>
                <DialogDescription>
                  {t(asking === "declined" ? "orders.move.confirm.declined" : "orders.move.confirm.cancelled")} {order.status === "approved" && t("orders.move.confirm.approvedStock")} {order.paymentMethod === "online" && order.paymentStatus === "paid" && t("orders.move.confirm.refund")}
                </DialogDescription>
              </DialogHeader>
              <MoveError move={move} />
              <DialogFooter>
                <Button variant="outline" disabled={move.isPending} onClick={() => setAsking(null)}>
                  {t("common.cancel")}
                </Button>
                <Button variant="destructive" loading={move.isPending} onClick={() => run({ to: asking })}>
                  {t(`orders.move.${asking}`)}
                </Button>
              </DialogFooter>
            </>
          )}
          {asking && ask === "restock" && (
            <>
              <DialogHeader>
                <DialogTitle>{t(`orders.move.${asking}`)}</DialogTitle>
                <DialogDescription>{t("orders.restock.question")}</DialogDescription>
              </DialogHeader>
              <MoveError move={move} />
              <DialogFooter>
                <Button variant="outline" disabled={move.isPending} loading={move.isPending && move.variables?.restock === false} onClick={() => run({ to: asking, restock: false })}>
                  {t("orders.restock.no")}
                </Button>
                <Button disabled={move.isPending} loading={move.isPending && move.variables?.restock === true} onClick={() => run({ to: asking, restock: true })}>
                  {t("orders.restock.yes")}
                </Button>
              </DialogFooter>
            </>
          )}
          {asking && ask === "ship" && <ShipForm order={order} move={move} onCancel={() => setAsking(null)} onShip={run} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function MoveError({ move }: { move: Move }) {
  const { t } = useT();
  if (!move.isError) return null;
  return (
    <Alert variant="destructive" role="alert">
      <AlertDescription>{t(errorKeyOf(move.error))}</AlertDescription>
    </Alert>
  );
}

/** Shipping, with the courier and its number if the merchant has them. */
function ShipForm({ order, move, onCancel, onShip }: { order: MerchantOrder; move: Move; onCancel: () => void; onShip: (body: MoveBody) => void }) {
  const { t } = useT();
  const [courier, setCourier] = useState(order.courier ?? "");
  const [tracking, setTracking] = useState(order.trackingNumber ?? "");
  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        onShip({ to: "shipped", ...(courier.trim() ? { courier: courier.trim() } : {}), ...(tracking.trim() ? { trackingNumber: tracking.trim() } : {}) });
      }}
    >
      <DialogHeader>
        <DialogTitle>{t("orders.ship.title")}</DialogTitle>
        <DialogDescription>{t("orders.ship.intro")}</DialogDescription>
      </DialogHeader>
      <TextField id="ship-courier" label={t("orders.courier")} maxLength={80} value={courier} onChange={(event) => setCourier(event.target.value)} />
      <TextField id="ship-tracking" label={t("orders.trackingNumber")} dir="ltr" maxLength={80} value={tracking} onChange={(event) => setTracking(event.target.value)} />
      <MoveError move={move} />
      <DialogFooter>
        <Button type="button" variant="outline" disabled={move.isPending} onClick={onCancel}>
          {t("common.cancel")}
        </Button>
        <Button type="submit" loading={move.isPending}>
          {t("orders.move.shipped")}
        </Button>
      </DialogFooter>
    </form>
  );
}
