/** The packages module's reads with their cache keys, and what is read again after a save. */
import { queryOptions } from "@tanstack/react-query";
import { queryClient } from "@/lib/api";
import { getAddOnPrices, getPackage, getPricingText, getTrialSettings, getVatNotes, listPackages, type Package } from "./packages.service";

export const packagesQuery = queryOptions({ queryKey: ["packages"], queryFn: ({ signal }) => listPackages(signal) });

export const packageQuery = (packageId: string) => queryOptions({ queryKey: ["package", packageId], queryFn: ({ signal }) => getPackage(packageId, signal) });

export const vatNotesQuery = queryOptions({ queryKey: ["vat-notes"], queryFn: ({ signal }) => getVatNotes(signal) });

export const trialSettingsQuery = queryOptions({ queryKey: ["trial-settings"], queryFn: ({ signal }) => getTrialSettings(signal) });
export const addOnPricesQuery = queryOptions({ queryKey: ["add-on-prices"], queryFn: ({ signal }) => getAddOnPrices(signal) });

export const pricingTextQuery = queryOptions({ queryKey: ["pricing-text"], queryFn: ({ signal }) => getPricingText(signal) });

/** After a save: the answer is the package as it now is, in the list and on its page. */
export function storePackage(pkg: Package): void {
  queryClient.setQueryData(packageQuery(pkg.id).queryKey, pkg);
  queryClient.setQueryData(packagesQuery.queryKey, (list) => list?.map((item) => (item.id === pkg.id ? pkg : item)));
  void queryClient.invalidateQueries({ queryKey: packagesQuery.queryKey });
}
