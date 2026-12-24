import { CURRENCY, formatMoney } from "@orvistra/content";
import { Field } from "@orvistra/ui/app/form-field";
import { Loader } from "@orvistra/ui/app/loader";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import { Input } from "@orvistra/ui/ui/input";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { errorText } from "@/lib/error-text";
import { amountText, parseAmount } from "@/modules/packages";
import { designSettingsQuery, setDesignPrice } from "../../shared/designs.service";

/**
 * The default price of a custom design: what a request is accepted at unless staff type another,
 * with a reason. Empty: none, so each request gets a price typed for it. Waits for the API. UI only.
 */
export function DesignPriceSection() {
  const queryClient = useQueryClient();
  const settings = useQuery(designSettingsQuery);
  const [editing, setEditing] = useState<string | null>(null);
  const [invalid, setInvalid] = useState(false);
  const save = useMutation({
    mutationFn: ({ price, revision }: { price: number | null; revision: number }) =>
      setDesignPrice(price, revision),
    onSuccess: (data) => {
      queryClient.setQueryData(designSettingsQuery.queryKey, data);
      setEditing(null);
    },
  });

  const submit = () => {
    if (editing === null || !settings.data) return;
    const price = editing.trim() === "" ? null : parseAmount(editing);
    if (editing.trim() !== "" && (price === null || price < 1)) return setInvalid(true);
    setInvalid(false);
    save.mutate({ price, revision: settings.data.revision });
  };

  return (
    <section
      aria-labelledby="design-price"
      className="space-y-3 rounded-2xl border border-border p-5"
    >
      <h2 id="design-price" className="text-lg font-semibold">
        Default price
      </h2>
      {settings.isPending && (
        <div className="flex h-12 items-center">
          <Loader />
        </div>
      )}
      {settings.isError && (
        <Alert variant="destructive">
          <AlertDescription className="flex flex-wrap items-center gap-3">
            <span>The price could not be read. {errorText(settings.error)}</span>
            <Button variant="outline" size="sm" onClick={() => void settings.refetch()}>
              Try again
            </Button>
          </AlertDescription>
        </Alert>
      )}
      {settings.data &&
        (editing === null ? (
          <div className="flex flex-wrap items-center gap-3">
            <p className="tabular-nums">
              {settings.data.price === null
                ? "None: each request is accepted with a price typed for it."
                : formatMoney(settings.data.price, CURRENCY, "en")}
            </p>
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                setEditing(settings.data.price === null ? "" : amountText(settings.data.price))
              }
            >
              Change
            </Button>
          </div>
        ) : (
          <form
            className="flex flex-wrap items-end gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              submit();
            }}
            noValidate
          >
            <Field
              id="design-price-input"
              label={`Price in ${CURRENCY}`}
              hint="Empty for none. A price set when a request is accepted keeps it."
              error={invalid ? { message: "Type an amount, like 5000 or 4999.50." } : undefined}
            >
              <Input
                id="design-price-input"
                inputMode="decimal"
                dir="ltr"
                className="max-w-48"
                value={editing}
                onChange={(event) => setEditing(event.target.value)}
                aria-invalid={invalid || undefined}
              />
            </Field>
            <Button
              type="button"
              variant="outline"
              disabled={save.isPending}
              onClick={() => setEditing(null)}
            >
              Cancel
            </Button>
            <Button type="submit" loading={save.isPending}>
              Save
            </Button>
          </form>
        ))}
      {save.isError && (
        <Alert variant="destructive">
          <AlertDescription>The price was not saved. {errorText(save.error)}</AlertDescription>
        </Alert>
      )}
    </section>
  );
}
