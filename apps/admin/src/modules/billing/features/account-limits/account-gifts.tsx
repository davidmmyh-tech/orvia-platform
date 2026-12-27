import { Field, fieldAria, FormError } from "@orvistra/ui/app/form-field";
import { Badge } from "@orvistra/ui/ui/badge";
import { Input } from "@orvistra/ui/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@orvistra/ui/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableRowHeader } from "@orvistra/ui/ui/table";
import { Textarea } from "@orvistra/ui/ui/textarea";
import { Controller } from "react-hook-form";
import type { AccountGift, LimitFeature } from "../../shared/billing.service";
import { when } from "../../shared/billing-labels";
import { ChangeDialog, ReasonField } from "../../shared/change.dialog";
import { GIFT_FEATURES, GIFT_LABELS, type GiftFeature, giftText } from "./account-limits.schema";
import { useGiveGift, useRevokeGift } from "./use-account-limits";

/**
 * Gifts (gifts.md): what staff gave this account on top of its plan, for good, with a way to give
 * one and to take one back. UI only; see useGiveGift and useRevokeGift.
 */
export function AccountGifts({
  accountId,
  gifts,
  unlimited,
}: {
  accountId: string;
  gifts: AccountGift[];
  /** What the account has without limit: not offered as a gift. */
  unlimited: LimitFeature[];
}) {
  const offered = GIFT_FEATURES.filter((feature) => !unlimited.includes(feature));
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="font-semibold">Gifts</h3>
        {offered.length > 0 && <GiveGiftDialog key={offered.join()} accountId={accountId} offered={offered} />}
      </div>
      <p className="text-sm text-muted-foreground">
        On top of the plan, for good: credits never expire, and storage, users and workspaces add to
        the plan&apos;s limit. The owner is told by email and sees a notice in the dashboard.
        {unlimited.length > 0 &&
          (offered.length > 0
            ? " What this account has without limit is not offered."
            : " Everything this account has is without limit, so there is nothing to give.")}
      </p>
      {gifts.length > 0 && (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Gift</TableHead>
              <TableHead>Given</TableHead>
              <TableHead>Reason</TableHead>
              <TableHead>Message to the customer</TableHead>
              <TableHead>
                <span className="sr-only">Actions</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {gifts.map((gift) => (
              <TableRow key={gift.id}>
                <TableRowHeader>
                  {giftText(gift)}
                  {gift.revokedAt && (
                    <Badge variant="off" className="ms-2">
                      Taken back
                    </Badge>
                  )}
                </TableRowHeader>
                <TableCell>{`${when(gift.givenAt)}${gift.givenByName ? `, ${gift.givenByName}` : ""}`}</TableCell>
                <TableCell>
                  {gift.reason}
                  {gift.revokedAt && (
                    <span className="block text-muted-foreground">
                      {`Taken back ${when(gift.revokedAt)}${gift.revokedByName ? `, ${gift.revokedByName}` : ""}: ${gift.revokeReason ?? ""}${gift.takenBack !== null ? ` (${gift.takenBack.toLocaleString("en")} credits left the balance)` : ""}`}
                    </span>
                  )}
                </TableCell>
                <TableCell>{gift.message ?? "—"}</TableCell>
                <TableCell>
                  <div className="flex justify-end">{!gift.revokedAt && <RevokeGiftDialog accountId={accountId} gift={gift} />}</div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
}

function GiveGiftDialog({ accountId, offered }: { accountId: string; offered: readonly GiftFeature[] }) {
  const f = useGiveGift(accountId, offered[0]!);
  const errors = f.form.formState.errors;
  return (
    <ChangeDialog
      trigger="Give a gift"
      title="Give this account a gift?"
      description="It is added on top of the plan and stays for good. The owner is told by email at once."
      doneText="Given. The owner has been told."
      action="Give"
      form={f}
      onSubmit={() => void f.submit()}
    >
      <FormError error={errors.root} />
      <Field id="gift-feature" label="What" error={errors.feature}>
        <Controller
          control={f.form.control}
          name="feature"
          render={({ field }) => (
            <Select value={field.value} onValueChange={field.onChange}>
              <SelectTrigger className="w-full" onBlur={field.onBlur} {...fieldAria("gift-feature", { error: errors.feature })}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {offered.map((feature) => (
                  <SelectItem key={feature} value={feature}>
                    {GIFT_LABELS[feature]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        />
      </Field>
      <Field id="gift-quantity" label="How much" error={errors.quantity}>
        <Input inputMode="numeric" dir="ltr" className="max-w-40" {...fieldAria("gift-quantity", { error: errors.quantity })} {...f.form.register("quantity")} />
      </Field>
      <Field id="gift-message" label="Message to the customer (optional)" hint="Shown in the dashboard and in the email, as written." error={errors.message}>
        <Textarea {...fieldAria("gift-message", { hint: "set", error: errors.message })} {...f.form.register("message")} />
      </Field>
      <ReasonField id="gift-reason" error={errors.reason} register={f.form.register("reason")} />
    </ChangeDialog>
  );
}

function RevokeGiftDialog({ accountId, gift }: { accountId: string; gift: AccountGift }) {
  const f = useRevokeGift(accountId, gift.id);
  const errors = f.form.formState.errors;
  return (
    <ChangeDialog
      trigger="Take back"
      title={`Take back ${giftText(gift)}?`}
      description={
        gift.feature === "aiCredits"
          ? "What is left of these credits leaves the balance; credits already used are not charged. The customer is not emailed."
          : "The limit drops by this much. Nothing the account has is removed; it cannot add more until it is back under its limit. The customer is not emailed."
      }
      doneText="Taken back."
      action="Take back"
      form={f}
      onSubmit={() => void f.submit()}
    >
      <FormError error={errors.root} />
      <ReasonField id={`revoke-${gift.id}-reason`} error={errors.reason} register={f.form.register("reason")} />
    </ChangeDialog>
  );
}
