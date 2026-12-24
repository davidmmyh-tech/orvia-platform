import { Checkbox } from "@orvistra/ui/ui/checkbox";
import { Label } from "@orvistra/ui/ui/label";
import type { ReactNode } from "react";
import { useT } from "@/lib/i18n";
import { localText } from "../../shared/catalog-rules";
import type { Category, Product } from "../../shared/catalog.service";
import { ChangeError, Part } from "../../shared/parts";
import { useProductPatch } from "./use-product";

/** The store's categories a product is in: ticked or cleared, saved at once. UI only; see useProductPatch. */
export function CategoriesCard({ workspaceId, product, categories, locked, settingsLink }: { workspaceId: string; product: Product; categories: readonly Category[]; locked: boolean; settingsLink?: (label: string) => ReactNode }) {
  const { t, locale } = useT();
  const patch = useProductPatch(workspaceId, product.id);
  const toggle = (categoryId: string, chosen: boolean) => patch.mutate({ categoryIds: categories.filter((category) => (category.id === categoryId ? chosen : product.categoryIds.includes(category.id))).map((category) => category.id) });
  return (
    <Part id="product-categories" title={t("catalog.categories.title")} action={settingsLink?.(t("catalog.categories.manage"))}>
      {categories.length === 0 ? (
        <p className="text-muted-foreground">{t("catalog.categories.none")}</p>
      ) : (
        <ul className="grid gap-x-6 sm:grid-cols-2 xl:grid-cols-1" aria-busy={patch.isPending}>
          {categories.map((category) => (
            <li key={category.id} className="flex min-h-11 items-center gap-2.5">
              <Checkbox id={`product-category-${category.id}`} checked={product.categoryIds.includes(category.id)} disabled={locked || patch.isPending} onCheckedChange={(checked) => toggle(category.id, checked === true)} />
              <Label htmlFor={`product-category-${category.id}`} className="text-[15px] font-normal">
                {localText(category.name, locale)}
              </Label>
            </li>
          ))}
        </ul>
      )}
      <ChangeError error={patch.error} />
    </Part>
  );
}
