import { PageLoader } from "@orvistra/ui/app/loader";
import { Badge } from "@orvistra/ui/ui/badge";
import { Button } from "@orvistra/ui/ui/button";
import { Checkbox } from "@orvistra/ui/ui/checkbox";
import { Input } from "@orvistra/ui/ui/input";
import { Label } from "@orvistra/ui/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@orvistra/ui/ui/select";
import { Table, TableAction, TableActions, TableBody, TableCell, TableEmpty, TableHead, TableHeader, TableLoadingRows, TableRow, TableRowHeader } from "@orvistra/ui/ui/table";
import { Download, Trash2 } from "lucide-react";
import { type ReactNode, useState } from "react";
import { PictureTile } from "@/lib/files/picture-tile";
import { useT } from "@/lib/i18n";
import { formatMoney, localText } from "../../shared/catalog-rules";
import type { Catalog, ProductFilter, ProductSummary } from "../../shared/catalog.service";
import { LoadFailed } from "../../shared/load-failed";
import { ProductStateBadge } from "../../shared/product-state";
import { DeleteProductDialog } from "./delete-product.dialog";
import { NewProductDialog } from "./new-product.dialog";
import { useDeleteProduct, useExportProducts, useProducts } from "./use-products";

const FILTERS = ["all", "draft", "ready", "published", "archived"] as const satisfies ReadonlyArray<ProductFilter | "all">;
const COLUMNS = 6;
const PAGE_ROWS = 6;

/**
 * A store's products (commerce/catalog.md): each with its state, price and what is left to sell,
 * narrowed by state, category, low stock or words. The links to a product, to the catalog's
 * settings and to the website page come from the route. UI only; see useProducts.
 */
export function ProductsPage({
  workspaceId,
  productLink,
  settingsLink,
  importLink,
  shippingLink,
  paymentsLink,
  websiteLink,
  team,
  onCreated,
}: {
  workspaceId: string;
  productLink: (productId: string, label: string) => ReactNode;
  settingsLink?: (label: string) => ReactNode;
  importLink?: (label: string) => ReactNode;
  shippingLink?: (label: string) => ReactNode;
  /** Shown to the account's owner and admins, who connect the store's payment account. */
  paymentsLink?: (label: string) => ReactNode;
  websiteLink?: (label: string) => ReactNode;
  /** The Store manager's card: the way to ask it for products, and what it has ready. */
  team?: ReactNode;
  /** Opens the new product's own page. */
  onCreated: (productId: string) => void;
}) {
  const { t, locale } = useT();
  const list = useProducts(workspaceId);
  const [adding, setAdding] = useState(false);
  const remove = useDeleteProduct(workspaceId);
  const download = useExportProducts(workspaceId);

  if (list.catalog.isPending) return <PageLoader label={t("catalog.loading")} />;
  if (list.catalog.isError) return <LoadFailed error={list.catalog.error} what={t("catalog.loadFailed")} retry={() => void list.catalog.refetch()} websiteLink={websiteLink} />;
  const catalog = list.catalog.data;
  const { products, items } = list;
  const none = products.isSuccess && items.length === 0;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-2">
          <h1 className="font-display text-2xl font-semibold">{t("catalog.title")}</h1>
          <p className="max-w-prose text-muted-foreground">{t("catalog.intro")}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {shippingLink?.(t("catalog.shipping.open"))}
          {catalog.canManage && paymentsLink?.(t("catalog.payments.open"))}
          {settingsLink?.(t("catalog.settings.open"))}
          {importLink?.(t("catalog.import"))}
          {catalog.products > 0 && (
            <Button variant="outline" size="sm" loading={download.isPending} onClick={() => download.mutate()}>
              <Download aria-hidden />
              {t("catalog.export")}
            </Button>
          )}
          <Button size="sm" onClick={() => setAdding(true)}>
            {t("catalog.new.open")}
          </Button>
        </div>
      </header>

      {download.isError && <LoadFailed error={download.error} what={t("catalog.export.failed")} retry={() => download.mutate()} />}

      {team}

      {/* Nothing to narrow in a store with no products. */}
      {catalog.products > 0 && (
        <div className="flex flex-wrap items-end gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="products-search">{t("catalog.filter.search")}</Label>
            <Input id="products-search" className="w-56" value={list.typed} onChange={(event) => list.setTyped(event.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="products-state">{t("catalog.filter.state")}</Label>
            <Select value={list.filter} onValueChange={(value) => list.setFilter(value as (typeof FILTERS)[number])}>
              <SelectTrigger id="products-state" className="w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {FILTERS.map((filter) => (
                  <SelectItem key={filter} value={filter}>
                    {t(filter === "all" ? "catalog.filter.all" : `catalog.state.${filter}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {list.categories.length > 0 && (
            <div className="space-y-1.5">
              <Label htmlFor="products-category">{t("catalog.filter.category")}</Label>
              <Select value={list.categoryId} onValueChange={list.setCategoryId}>
                <SelectTrigger id="products-category" className="w-44">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t("catalog.filter.anyCategory")}</SelectItem>
                  {list.categories.map((category) => (
                    <SelectItem key={category.id} value={category.id}>
                      {localText(category.name, locale)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
          {catalog.lowStock !== null && (
            <div className="flex min-h-11 items-center gap-2.5">
              <Checkbox id="products-low" checked={list.low} onCheckedChange={(checked) => list.setLow(checked === true)} />
              <Label htmlFor="products-low" className="text-[15px] font-normal">
                {t("catalog.filter.low")}
              </Label>
            </div>
          )}
        </div>
      )}

      {products.isError ? (
        <LoadFailed error={products.error} what={t("catalog.list.failed")} retry={() => void products.refetch()} />
      ) : (
        <Table aria-busy={products.isFetching}>
          <TableHeader>
            <TableRow>
              <TableHead>{t("catalog.column.product")}</TableHead>
              <TableHead>{t("catalog.state.label")}</TableHead>
              <TableHead>{t("catalog.column.price")}</TableHead>
              <TableHead>{t("catalog.column.stock")}</TableHead>
              <TableHead>{t("catalog.column.variants")}</TableHead>
              <TableHead className="text-end">{t("catalog.actions")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {products.isPending ? (
              <TableLoadingRows rows={PAGE_ROWS} columns={COLUMNS} />
            ) : none ? (
              list.narrowed ? (
                <TableEmpty
                  colSpan={COLUMNS}
                  title={t("catalog.list.noMatch")}
                  action={
                    <Button variant="outline" size="sm" onClick={list.clear}>
                      {t("catalog.filter.clear")}
                    </Button>
                  }
                />
              ) : (
                <TableEmpty
                  colSpan={COLUMNS}
                  title={t("catalog.list.empty")}
                  description={t("catalog.list.empty.next")}
                  action={
                    <Button size="sm" onClick={() => setAdding(true)}>
                      {t("catalog.new.first")}
                    </Button>
                  }
                />
              )
            ) : (
              items.map((product) => <ProductRow key={product.id} workspaceId={workspaceId} product={product} catalog={catalog} link={productLink} onDelete={remove.ask} />)
            )}
          </TableBody>
        </Table>
      )}

      {products.hasNextPage && (
        <div className="flex justify-center">
          <Button variant="outline" size="sm" loading={products.isFetchingNextPage} onClick={() => void products.fetchNextPage()}>
            {t("catalog.list.more")}
          </Button>
        </div>
      )}

      <DeleteProductDialog remove={remove} />
      <NewProductDialog workspaceId={workspaceId} languages={catalog.languages} open={adding} onOpenChange={setAdding} onCreated={onCreated} />
    </div>
  );
}

function ProductRow({ workspaceId, product, catalog, link, onDelete }: { workspaceId: string; product: ProductSummary; catalog: Catalog; link: (productId: string, label: string) => ReactNode; onDelete: (product: { id: string; title: string }) => void }) {
  const { t, locale } = useT();
  const title = localText(product.title, locale) || t("catalog.untitled");
  const money = (amount: number) => formatMoney(amount, catalog.currency, catalog.minorUnits, locale);
  const price = product.priceFrom === null ? t("catalog.none") : product.priceTo !== null && product.priceTo !== product.priceFrom ? t("catalog.price.range", { from: money(product.priceFrom), to: money(product.priceTo) }) : money(product.priceFrom);
  return (
    <TableRow>
      <TableRowHeader>
        <div className="flex items-center gap-3">
          {product.coverFileId ? <PictureTile workspaceId={workspaceId} fileId={product.coverFileId} name={title} className="size-11" /> : <span aria-hidden className="size-11 shrink-0 rounded-lg border border-dashed border-border bg-subtle" />}
          <span className="min-w-0 font-medium">{link(product.id, title)}</span>
        </div>
      </TableRowHeader>
      <TableCell>
        <ProductStateBadge state={product.state} archived={product.archived} />
      </TableCell>
      <TableCell className="tabular-nums">
        {price}
      </TableCell>
      <TableCell className="tabular-nums">
        <span className="flex flex-wrap items-center gap-2">
          {product.stock === null ? t("catalog.none") : new Intl.NumberFormat(locale).format(product.stock)}
          {product.low && <Badge variant="warn">{t("catalog.low")}</Badge>}
        </span>
      </TableCell>
      <TableCell className="tabular-nums">
        {new Intl.NumberFormat(locale).format(product.variants)}
      </TableCell>
      <TableCell>
        <TableActions>
          <TableAction tone="negative" label={t("catalog.delete.named", { name: title })} onClick={() => onDelete({ id: product.id, title })}>
            <Trash2 aria-hidden />
          </TableAction>
        </TableActions>
      </TableCell>
    </TableRow>
  );
}
