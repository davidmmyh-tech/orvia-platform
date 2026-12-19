import { zodResolver } from "@hookform/resolvers/zod";
import { ApiError } from "@orvistra/api-client";
import { useAppForm } from "@orvistra/api-client/form";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { queryClient } from "@/lib/api";
import { catalogQuery, categoriesQuery, productChanged, productKey, productQuery, productsKey, specsQuery } from "../../shared/catalog-queries";
import {
  actOnProduct,
  addVariant,
  type BuyerField,
  deleteProduct,
  type Product,
  type ProductAction,
  type ProductBody,
  type ProductOption,
  type ProductVariant,
  removeVariant,
  saveBuyerFields,
  saveOptions,
  saveSections,
  saveSpecValues,
  type Spec,
  updateProduct,
  updateVariant,
} from "../../shared/catalog.service";
import {
  altSchema,
  type AltValues,
  type BuyerFieldValues,
  buyerFieldSchema,
  buyerFieldValues,
  detailsSchema,
  type DetailsValues,
  detailsValues,
  optionSchema,
  type OptionValues,
  optionValues,
  type SectionValues,
  specFormValues,
  type SpecFormValues,
  specProblems,
  toBuyerFields,
  toDetailsBody,
  toMovedSections,
  toSections,
  toOptionsBody,
  toSpecValues,
  toVariantBody,
  variantSchema,
  type VariantValues,
  variantValues,
} from "./product.schema";

/** The product page's data and its forms. Every change answers the whole product, which is shown at once. No markup. */

export function useProduct(workspaceId: string, productId: string) {
  const catalog = useQuery(catalogQuery(workspaceId));
  const product = useQuery({ ...productQuery(workspaceId, productId), enabled: catalog.isSuccess });
  const categories = useQuery({ ...categoriesQuery(workspaceId), enabled: catalog.isSuccess });
  const specs = useQuery({ ...specsQuery(workspaceId), enabled: catalog.isSuccess });
  return { catalog, product, categories, specs, notFound: product.error instanceof ApiError && product.error.status === 404 };
}

/** One change to the product, saved at once: the product the API answers replaces what is shown. */
function useChange<Input>(workspaceId: string, change: (input: Input) => Promise<Product>, onDone?: (product: Product) => void) {
  return useMutation({
    mutationFn: change,
    onSuccess: (product) => {
      productChanged(workspaceId, product);
      onDone?.(product);
    },
  });
}

/** Publishing, taking back, archiving, restoring, copying and deleting. `onCopied` opens the copy; `onDeleted` leaves the page. */
export function useProductActions(workspaceId: string, productId: string, onCopied: (productId: string) => void, onDeleted: () => void) {
  const act = useMutation({
    mutationFn: (action: ProductAction) => actOnProduct(workspaceId, productId, action),
    onSuccess: (product, action) => {
      productChanged(workspaceId, product);
      if (action === "duplicate") onCopied(product.id);
    },
  });
  const remove = useMutation({
    mutationFn: () => deleteProduct(workspaceId, productId),
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: productKey(workspaceId, productId) });
      void queryClient.invalidateQueries({ queryKey: productsKey(workspaceId) });
      void queryClient.invalidateQueries({ queryKey: catalogQuery(workspaceId).queryKey });
      onDeleted();
    },
  });
  return { act, remove };
}

export function useDetailsForm(workspaceId: string, product: Product, onSaved: () => void) {
  const form = useAppForm<DetailsValues>({ resolver: zodResolver(detailsSchema), defaultValues: detailsValues(product) });
  const save = useChange(workspaceId, (values: DetailsValues) => updateProduct(workspaceId, product.id, toDetailsBody(values)), (saved) => {
    form.reset(detailsValues(saved));
    onSaved();
  });
  return { form, submit: form.handleSubmit((values) => save.mutate(values, { onError: (error) => form.setServerErrors(error) })), pending: save.isPending, error: save.error };
}

/** The parts of a product saved the moment they change: its pictures and its categories. */
export function useProductPatch(workspaceId: string, productId: string) {
  return useChange(workspaceId, (body: ProductBody) => updateProduct(workspaceId, productId, body));
}

/**
 * The product's options, one open at a time. Saving one sends the whole set (the API plans what
 * happens to the variants and refuses what would lose stock); `at` past the end is a new option.
 */
export function useOptions(workspaceId: string, product: Product) {
  const [open, setOpen] = useState<number | null>(null);
  const save = useChange(workspaceId, ({ at, edited, all }: { at: number; edited: OptionValues | null; all: boolean }) => saveOptions(workspaceId, product.id, toOptionsBody(product.options, at, edited, all)), () => setOpen(null));
  return { open, setOpen, save };
}

export function useOptionForm(option: ProductOption | undefined) {
  return useAppForm<OptionValues>({ resolver: zodResolver(optionSchema), defaultValues: optionValues(option) });
}

/** The words that say what a picture shows, for people who cannot see it and for search engines. */
export function useAltForm(alt: AltValues) {
  return useAppForm<AltValues>({ resolver: zodResolver(altSchema), defaultValues: alt });
}

/** One variant's price, cost, stock, SKU and its own picture. */
export function useVariantForm(workspaceId: string, productId: string, variant: ProductVariant, minorUnits: number, onSaved: () => void) {
  const form = useAppForm<VariantValues>({ resolver: zodResolver(variantSchema(minorUnits)), defaultValues: variantValues(variant, minorUnits) });
  const save = useChange(workspaceId, (values: VariantValues) => updateVariant(workspaceId, productId, variant.id, toVariantBody(values, minorUnits)), onSaved);
  return { form, submit: form.handleSubmit((values) => save.mutate(values, { onError: (error) => form.setServerErrors(error) })), pending: save.isPending, error: save.error };
}

/** Adding a combination that does not exist yet, and removing one. */
export function useVariants(workspaceId: string, productId: string) {
  const add = useChange(workspaceId, (valueIds: string[]) => addVariant(workspaceId, productId, valueIds));
  const remove = useChange(workspaceId, (variantId: string) => removeVariant(workspaceId, productId, variantId));
  return { add, remove };
}

/** What the product states for the store's specs: one form, saved as a whole. */
export function useSpecValues(workspaceId: string, product: Product, specs: readonly Spec[], onSaved: () => void) {
  const [values, setValues] = useState<SpecFormValues>(() => specFormValues(specs, product.specs));
  const [checked, setChecked] = useState(false);
  const problems = checked ? specProblems(specs, values) : [];
  const save = useChange(workspaceId, () => saveSpecValues(workspaceId, product.id, toSpecValues(specs, values)), onSaved);
  return {
    values,
    set: (specId: string, value: SpecFormValues[string]) => setValues((before) => ({ ...before, [specId]: value })),
    problems,
    submit: () => {
      setChecked(true);
      if (specProblems(specs, values).length === 0) save.mutate(undefined);
    },
    pending: save.isPending,
    error: save.error,
  };
}

/** What the product asks the shopper, one field open at a time; saving one sends the whole list. */
export function useBuyerFields(workspaceId: string, product: Product) {
  const [open, setOpen] = useState<number | null>(null);
  const save = useChange(workspaceId, ({ at, edited }: { at: number; edited: BuyerFieldValues | null }) => saveBuyerFields(workspaceId, product.id, toBuyerFields(product.buyerFields, at, edited)), () => setOpen(null));
  return { open, setOpen, save };
}

/** The product's formatted sections, one open at a time; saving or moving one sends the whole list. */
export function useSections(workspaceId: string, product: Product) {
  const [open, setOpen] = useState<number | null>(null);
  const save = useChange(workspaceId, ({ at, edited }: { at: number; edited: SectionValues | null }) => saveSections(workspaceId, product.id, toSections(product.sections, at, edited)), () => setOpen(null));
  const move = useChange(workspaceId, ({ at, by }: { at: number; by: -1 | 1 }) => saveSections(workspaceId, product.id, toMovedSections(product.sections, at, by)));
  return { open, setOpen, save, move };
}

export function useBuyerFieldForm(field: BuyerField | undefined) {
  return useAppForm<BuyerFieldValues>({ resolver: zodResolver(buyerFieldSchema), defaultValues: buyerFieldValues(field) });
}
