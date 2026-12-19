import { Field, fieldAria, FormError, TextField } from "@orvistra/ui/app/form-field";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Badge } from "@orvistra/ui/ui/badge";
import { Button } from "@orvistra/ui/ui/button";
import { Checkbox } from "@orvistra/ui/ui/checkbox";
import { Label } from "@orvistra/ui/ui/label";
import { Textarea } from "@orvistra/ui/ui/textarea";
import { Controller } from "react-hook-form";
import { useT } from "@/lib/i18n";
import { CAPS } from "../../shared/brief-options";
import type { BriefDraft, BriefProduct } from "../../shared/brief.service";
import { productValues, type ProductValues } from "./brief.schema";
import { type OpenPart, useProductForm, useRemoveProduct } from "./use-brief";

/** One product's form, in place of its row. UI only; see useProductForm. */
function ProductForm({
  workspaceId,
  productId,
  values,
  onSaved,
  onCancel,
}: {
  workspaceId: string;
  productId: string | null;
  values: ProductValues;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const { t } = useT();
  const { form, submit, pending } = useProductForm({ workspaceId, productId, values, onSaved });
  const { errors } = form.formState;
  return (
    <form className="space-y-4 rounded-lg border border-border p-4" onSubmit={submit} noValidate>
      <TextField
        id="brief-product-name"
        label={t("brief.product.name")}
        error={errors.name}
        maxLength={CAPS.productName}
        {...form.register("name")}
      />
      <Field id="brief-product-description" label={t("brief.product.description")} error={errors.description}>
        <Textarea
          {...fieldAria("brief-product-description", { error: errors.description })}
          rows={2}
          maxLength={CAPS.productText}
          {...form.register("description")}
        />
      </Field>
      <Field id="brief-product-difference" label={t("brief.product.difference")} error={errors.difference}>
        <Textarea
          {...fieldAria("brief-product-difference", { error: errors.difference })}
          rows={2}
          maxLength={CAPS.productText}
          {...form.register("difference")}
        />
      </Field>
      <TextField
        id="brief-product-price"
        label={t("brief.product.priceRange")}
        error={errors.priceRange}
        maxLength={CAPS.priceRange}
        {...form.register("priceRange")}
      />
      <TextField
        id="brief-product-link"
        label={t("brief.product.link")}
        error={errors.link}
        dir="ltr"
        inputMode="url"
        maxLength={CAPS.link}
        {...form.register("link")}
      />
      <Controller
        control={form.control}
        name="isKey"
        render={({ field }) => (
          <div>
            <div className="flex min-h-11 items-center gap-2.5">
              <Checkbox
                id="brief-product-key"
                aria-describedby="brief-product-key-hint"
                checked={field.value}
                onCheckedChange={(checked) => field.onChange(checked === true)}
              />
              <Label htmlFor="brief-product-key" className="text-[15px] font-normal">
                {t("brief.product.isKey")}
              </Label>
            </div>
            <p id="brief-product-key-hint" className="text-[13px] text-muted-foreground">
              {t("brief.product.isKey.hint")}
            </p>
          </div>
        )}
      />
      <FormError error={errors.root} />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" loading={pending}>
          {t("brief.save")}
        </Button>
        <Button type="button" variant="outline" disabled={pending} onClick={onCancel}>
          {t("brief.cancel")}
        </Button>
      </div>
    </form>
  );
}

const draftPart = (index: number) => `product:draft-${index}` as const;

/**
 * The brief's products: a summary row each, opened one at a time. Drafted products wait under
 * them until each is checked and added, or dismissed.
 */
export function ProductsSection({
  workspaceId,
  products,
  drafts,
  canEdit,
  open,
  setOpen,
  onDraftDone,
}: {
  workspaceId: string;
  products: BriefProduct[];
  drafts: BriefDraft["products"];
  canEdit: boolean;
  open: OpenPart;
  setOpen: (part: OpenPart) => void;
  /** A drafted product was added or dismissed. */
  onDraftDone: (index: number) => void;
}) {
  const { t } = useT();
  const { remove, removing, failed } = useRemoveProduct(workspaceId);
  const busy = open !== null;
  const full = products.length >= CAPS.products;
  const close = () => setOpen(null);

  return (
    <div className="space-y-4">
      <p className="text-muted-foreground">{t("brief.products.intro")}</p>
      {failed && (
        <Alert variant="destructive">
          <AlertDescription>{t("brief.products.removeFailed")}</AlertDescription>
        </Alert>
      )}
      {products.length === 0 && drafts.length === 0 && open !== "product:new" && (
        <p className="text-muted-foreground">{t("brief.products.none")}</p>
      )}
      <ul className="space-y-2">
        {products.map((product) =>
          open === `product:${product.id}` ? (
            <li key={product.id}>
              <ProductForm
                workspaceId={workspaceId}
                productId={product.id}
                values={productValues(product)}
                onSaved={close}
                onCancel={close}
              />
            </li>
          ) : (
            <li
              key={product.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border px-4 py-3"
            >
              <div className="min-w-0 space-y-1">
                <p className="flex flex-wrap items-center gap-2 font-medium" dir="auto">
                  {product.name}
                  {product.isKey && <Badge variant="info">{t("brief.products.key")}</Badge>}
                </p>
                <p className="break-words text-[13px] text-muted-foreground" dir="auto">
                  {product.description}
                </p>
              </div>
              {canEdit && (
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={busy}
                    aria-label={t("brief.products.edit.label", { name: product.name })}
                    onClick={() => setOpen(`product:${product.id}`)}
                  >
                    {t("brief.edit")}
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={busy}
                    loading={removing === product.id}
                    aria-label={t("brief.products.remove.label", { name: product.name })}
                    onClick={() => remove(product.id)}
                  >
                    {t("brief.products.remove")}
                  </Button>
                </div>
              )}
            </li>
          ),
        )}
        {canEdit &&
          drafts.map((draft, index) =>
            open === draftPart(index) ? (
              <li key={`draft-${index}`}>
                <ProductForm
                  workspaceId={workspaceId}
                  productId={null}
                  values={productValues(draft)}
                  onSaved={() => {
                    onDraftDone(index);
                    close();
                  }}
                  onCancel={close}
                />
              </li>
            ) : (
              <li
                key={`draft-${index}`}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-dashed border-border px-4 py-3"
              >
                <p className="flex min-w-0 flex-wrap items-center gap-2 font-medium" dir="auto">
                  {draft.name ?? t("brief.products.new")}
                  <Badge variant="warn">{t("brief.draft")}</Badge>
                </p>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    disabled={busy || full}
                    aria-label={t("brief.products.draft.check.label", {
                      name: draft.name ?? t("brief.products.new"),
                    })}
                    onClick={() => setOpen(draftPart(index))}
                  >
                    {t("brief.products.draft.check")}
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={busy}
                    aria-label={t("brief.products.draft.dismiss.label", {
                      name: draft.name ?? t("brief.products.new"),
                    })}
                    onClick={() => onDraftDone(index)}
                  >
                    {t("brief.products.draft.dismiss")}
                  </Button>
                </div>
              </li>
            ),
          )}
      </ul>
      {open === "product:new" && (
        <ProductForm
          workspaceId={workspaceId}
          productId={null}
          values={productValues()}
          onSaved={close}
          onCancel={close}
        />
      )}
      {canEdit && full && <p className="text-[13px] text-muted-foreground">{t("brief.products.full")}</p>}
      {canEdit && !full && open !== "product:new" && (
        <Button variant="outline" disabled={busy} onClick={() => setOpen("product:new")}>
          {t("brief.products.add")}
        </Button>
      )}
    </div>
  );
}
