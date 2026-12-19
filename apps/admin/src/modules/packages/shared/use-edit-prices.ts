import { zodResolver } from "@hookform/resolvers/zod";
import { useAppForm } from "@orvistra/api-client/form";
import { useMutation } from "@tanstack/react-query";
import { useWatch } from "react-hook-form";
import { editPricesSchema, type EditPricesValues, pricesToValues, valuesToPrices } from "./edit-prices.schema";
import { storePackage } from "./packages-queries";
import { type Package, setPackagePrices } from "./packages.service";

/** The price editor. Waits for the API: a price change reaches the landing. No markup. */
export function useEditPrices(pkg: Package, onSaved: () => void) {
  const form = useAppForm<EditPricesValues>({ resolver: zodResolver(editPricesSchema), defaultValues: pricesToValues(pkg.prices) });
  const values = useWatch({ control: form.control }) as EditPricesValues;
  const save = useMutation({
    mutationFn: (next: EditPricesValues) => setPackagePrices(pkg.id, { revision: pkg.revision, prices: valuesToPrices(next) }),
    onSuccess: (saved) => {
      storePackage(saved);
      onSaved();
    },
    onError: (error) => form.setServerErrors(error),
  });
  return {
    form,
    /** What is typed so far, as prices: the discounts beside the cells use it. */
    typed: valuesToPrices(values),
    submit: form.handleSubmit((next) => save.mutate(next)),
    pending: save.isPending,
    reset: () => {
      form.reset(pricesToValues(pkg.prices));
      save.reset();
    },
  };
}
