import { ApiError } from "@orvistra/api-client";
import { errorKeyOf } from "@orvistra/api-client/form";
import { PageLoader } from "@orvistra/ui/app/loader";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Badge } from "@orvistra/ui/ui/badge";
import { Button } from "@orvistra/ui/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@orvistra/ui/ui/card";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow, TableRowHeader } from "@orvistra/ui/ui/table";
import { Textarea } from "@orvistra/ui/ui/textarea";
import { TextField } from "@orvistra/ui/app/form-field";
import { Printer } from "lucide-react";
import { type ReactNode, useState } from "react";
import { useT } from "@/lib/i18n";
import { formatMoney, localText } from "../../shared/catalog-rules";
import { LoadFailed } from "../../shared/load-failed";
import { OrderStatusBadge, PaymentBadge } from "../../shared/order-parts";
import { formatCount, formatWhen } from "../../shared/order-rules";
import type { MerchantOrder, OrderStatus, PaymentStatus } from "../../shared/orders.service";
import { EditOrderDialog } from "./edit-order.dialog";
import { MoveActions } from "./move-actions";
import { OrderSourceCard } from "./order-source.card";
import { PackingSheet } from "./packing-sheet";
import { useOrder } from "./use-order";

/** The longest note, as ORDER_BOUNDS.merchantNote in the API. */
const NOTE_MAX = 2000;

/**
 * One order (commerce/orders.md): what was ordered and its totals, its next moves, the shopper and
 * where it goes, payment, the courier, the store's note, and its history. UI only; see useOrder.
 */
export function OrderPage({ workspaceId, orderId, back }: { workspaceId: string; orderId: string; back: (label: string) => ReactNode }) {
  const { t, locale } = useT();
  const { order: query, country, move, payment, courier, note } = useOrder(workspaceId, orderId);
  const [editing, setEditing] = useState(false);

  if (query.isPending) return <PageLoader label={t("orders.order.loading")} />;
  if (query.isError) {
    if (query.error instanceof ApiError && query.error.status === 404)
      return (
        <div className="space-y-4">
          <Alert>
            <AlertDescription>{t("orders.order.notFound")}</AlertDescription>
          </Alert>
          {back(t("orders.order.back"))}
        </div>
      );
    return <LoadFailed error={query.error} what={t("orders.order.loadFailed")} retry={() => void query.refetch()} />;
  }
  const order = query.data;
  const money = (amount: number) => formatMoney(amount, order.currency, order.minorUnits, locale);
  const label = (line: MerchantOrder["lines"][number]) => [localText(line.title, locale), line.options.map((option) => localText(option.value, locale)).join(" / ")].filter(Boolean).join(" · ");
  const place = placeOf(order, locale);
  const seesCost = order.lines.some((line) => line.unitCost !== null);

  return (
    <div className="space-y-6">
      <div>{back(t("orders.order.back"))}</div>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-2">
          <h1 className="font-display text-2xl font-semibold" dir="ltr">
            {order.reference}
          </h1>
          <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <OrderStatusBadge status={order.status} />
            <PaymentBadge status={order.paymentStatus} />
            {order.channel !== "website" && <Badge variant="outline">{t(`orders.source.${order.channel}`)}</Badge>}
            <span>{t("orders.order.placed", { time: formatWhen(order.placedAt, locale) })}</span>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {order.editable && (
            <Button variant="outline" size="sm" onClick={() => setEditing(true)}>
              {t("orders.order.edit")}
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={() => window.print()}>
            <Printer aria-hidden />
            {t("orders.order.print")}
          </Button>
        </div>
      </header>

      <MoveActions order={order} move={move} />
      {order.next.length === 0 && (
        <Alert>
          <AlertDescription>
            {t("orders.order.ended")} {order.restocked === true && t("orders.order.restocked")} {order.restocked === false && t("orders.order.notRestocked")}
          </AlertDescription>
        </Alert>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>{t("orders.order.lines")}</CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("orders.order.col.item")}</TableHead>
                    <TableHead>{t("orders.order.col.quantity")}</TableHead>
                    <TableHead>{t("orders.order.col.price")}</TableHead>
                    {seesCost && <TableHead>{t("orders.order.col.cost")}</TableHead>}
                    <TableHead>{t("orders.order.col.total")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {order.lines.map((line) => (
                    <TableRow key={line.id}>
                      <TableRowHeader>
                        <span className="font-medium">{label(line)}</span>
                        {line.answers.map((answer) => (
                          <span key={answer.label.en} className="block text-[13px] text-muted-foreground">
                            {localText(answer.label, locale)}: {answer.answer}
                          </span>
                        ))}
                      </TableRowHeader>
                      <TableCell className="tabular-nums">{formatCount(line.quantity, locale)}</TableCell>
                      <TableCell className="tabular-nums">{money(line.unitPrice)}</TableCell>
                      {seesCost && <TableCell className="tabular-nums">{line.unitCost === null ? "—" : money(line.unitCost)}</TableCell>}
                      <TableCell className="tabular-nums">{money(line.lineTotal)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
                <TableFooter>
                  <Total label={t("orders.order.subtotal")} value={money(order.subtotal)} span={seesCost ? 4 : 3} />
                  {order.discount && <Total label={t("orders.order.discount", { name: order.discount.code ?? localText(order.discount.name, locale) })} value={money(-order.discount.amount)} span={seesCost ? 4 : 3} />}
                  <Total label={t("orders.order.shipping")} value={order.shipping === 0 ? t("orders.order.free") : money(order.shipping)} span={seesCost ? 4 : 3} />
                  <Total label={t("orders.order.total")} value={money(order.total)} span={seesCost ? 4 : 3} strong />
                </TableFooter>
              </Table>
            </CardContent>
          </Card>
          <NoteCard order={order} note={note} />
          <HistoryCard order={order} />
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>{t("orders.order.shopper")}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-1 text-sm">
              <p className="font-medium">{order.shopperName}</p>
              <p dir="ltr" className="text-start">
                <a className="underline-offset-4 hover:underline" href={`tel:${order.shopperPhone}`}>
                  {order.shopperPhone}
                </a>
              </p>
              <p dir="ltr" className="text-start text-muted-foreground">
                {order.shopperEmail || t("orders.order.noEmail")}
              </p>
              {order.note && (
                <p className="pt-2">
                  <span className="font-medium">{t("orders.order.shopperNote")}: </span>
                  {order.note}
                </p>
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>{t("orders.order.way")}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-1 text-sm">
              <p className="font-medium">{localText(order.way.name, locale)}</p>
              <p>{place}</p>
            </CardContent>
          </Card>
          {order.source && <OrderSourceCard workspaceId={workspaceId} source={order.source} />}
          <Card>
            <CardHeader>
              <CardTitle>{t("orders.payment.title")}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <p className="flex items-center gap-2">
                {t(order.paymentMethod === "online" ? "orders.payment.online" : "orders.payment.cash")} <PaymentBadge status={order.paymentStatus} />
              </p>
              {order.paymentMethod === "online" && <p className="text-muted-foreground">{t("orders.payment.online.note")}</p>}
              <div className="flex flex-wrap gap-2">
                {(order.paymentNext as PaymentStatus[]).map((to) => (
                  <Button key={to} variant="outline" size="sm" loading={payment.isPending && payment.variables === to} disabled={payment.isPending} onClick={() => payment.mutate(to)}>
                    {t(`orders.payment.to.${to}`)}
                  </Button>
                ))}
              </div>
              {payment.isError && (
                <p role="alert" className="text-destructive">
                  {t(errorKeyOf(payment.error))}
                </p>
              )}
            </CardContent>
          </Card>
          <CourierCard order={order} courier={courier} />
        </div>
      </div>

      <EditOrderDialog workspaceId={workspaceId} order={order} country={country} label={label} open={editing} onOpenChange={setEditing} />
      <PackingSheet order={order} label={label} place={place} />
    </div>
  );
}

/** Where it goes, in words: the address, or the pick-up place. */
function placeOf(order: MerchantOrder, locale: "en" | "ar"): string {
  if (order.way.kind === "pickup") return order.way.pickupAddress ? localText(order.way.pickupAddress, locale) : "";
  const address = order.address;
  if (!address) return "";
  return [address.line, address.area?.name[locale] || address.area?.name.en, address.governorate?.name[locale], address.city].filter(Boolean).join(locale === "ar" ? "، " : ", ");
}

function Total({ label, value, span, strong }: { label: string; value: string; span: number; strong?: boolean }) {
  return (
    <TableRow>
      <TableCell colSpan={span} className={strong ? "font-semibold" : undefined}>
        {label}
      </TableCell>
      <TableCell className={strong ? "font-semibold tabular-nums" : "tabular-nums"}>{value}</TableCell>
    </TableRow>
  );
}

function CourierCard({ order, courier }: { order: MerchantOrder; courier: ReturnType<typeof useOrder>["courier"] }) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(order.courier ?? "");
  const [tracking, setTracking] = useState(order.trackingNumber ?? "");
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("orders.courier.title")}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        {open ? (
          <form
            className="space-y-3"
            onSubmit={(event) => {
              event.preventDefault();
              courier.mutate({ courier: name.trim(), trackingNumber: tracking.trim() }, { onSuccess: () => setOpen(false) });
            }}
          >
            <TextField id="order-courier" label={t("orders.courier")} maxLength={80} value={name} onChange={(event) => setName(event.target.value)} />
            <TextField id="order-tracking" label={t("orders.trackingNumber")} dir="ltr" maxLength={80} value={tracking} onChange={(event) => setTracking(event.target.value)} />
            {courier.isError && (
              <p role="alert" className="text-destructive">
                {t(errorKeyOf(courier.error))}
              </p>
            )}
            <div className="flex gap-2">
              <Button type="submit" size="sm" loading={courier.isPending}>
                {t("catalog.done")}
              </Button>
              <Button type="button" variant="outline" size="sm" disabled={courier.isPending} onClick={() => setOpen(false)}>
                {t("common.cancel")}
              </Button>
            </div>
          </form>
        ) : (
          <>
            {order.courier || order.trackingNumber ? (
              <dl className="space-y-1">
                {order.courier && (
                  <div className="flex gap-2">
                    <dt className="text-muted-foreground">{t("orders.courier")}:</dt>
                    <dd>{order.courier}</dd>
                  </div>
                )}
                {order.trackingNumber && (
                  <div className="flex gap-2">
                    <dt className="text-muted-foreground">{t("orders.trackingNumber")}:</dt>
                    <dd dir="ltr">{order.trackingNumber}</dd>
                  </div>
                )}
              </dl>
            ) : (
              <p className="text-muted-foreground">{t("orders.courier.none")}</p>
            )}
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setName(order.courier ?? "");
                setTracking(order.trackingNumber ?? "");
                setOpen(true);
              }}
            >
              {t("orders.courier.edit")}
            </Button>
          </>
        )}
      </CardContent>
    </Card>
  );
}

function NoteCard({ order, note }: { order: MerchantOrder; note: ReturnType<typeof useOrder>["note"] }) {
  const { t } = useT();
  const [text, setText] = useState(order.merchantNote);
  const changed = text.trim() !== order.merchantNote;
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <label htmlFor="order-note">{t("orders.order.note")}</label>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <p id="order-note-hint" className="text-sm text-muted-foreground">
          {t("orders.order.note.hint")}
        </p>
        <Textarea id="order-note" aria-describedby="order-note-hint" rows={3} maxLength={NOTE_MAX} value={text} onChange={(event) => setText(event.target.value)} />
        <div className="flex flex-wrap items-center gap-3">
          <Button size="sm" variant="outline" loading={note.isPending} disabled={!changed} onClick={() => note.mutate(text.trim())}>
            {t("orders.order.note.save")}
          </Button>
          <span role="status" className="text-sm text-muted-foreground">
            {note.isSuccess && !changed && t("orders.order.note.saved")}
          </span>
          {note.isError && (
            <span role="alert" className="text-sm text-destructive">
              {t(errorKeyOf(note.error))}
            </span>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

function HistoryCard({ order }: { order: MerchantOrder }) {
  const { t, locale } = useT();
  const what = (event: MerchantOrder["events"][number]): string => {
    if (event.kind === "status") return t(`orders.status.${event.to as OrderStatus}`);
    if (event.kind === "payment") return t("orders.event.payment", { to: t(`orders.payment.${event.to as PaymentStatus}`) });
    return t(`orders.event.${event.kind}`);
  };
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("orders.order.history")}</CardTitle>
      </CardHeader>
      <CardContent>
        <ol className="space-y-2 text-sm">
          {[...order.events].reverse().map((event, index) => (
            <li key={`${event.at}-${String(index)}`} className="flex flex-wrap gap-x-2">
              <span className="font-medium">{what(event)}</span>
              <span className="text-muted-foreground">
                {formatWhen(event.at, locale)}
                {event.byName && ` · ${t("orders.event.by", { name: event.byName })}`}
              </span>
            </li>
          ))}
        </ol>
      </CardContent>
    </Card>
  );
}
