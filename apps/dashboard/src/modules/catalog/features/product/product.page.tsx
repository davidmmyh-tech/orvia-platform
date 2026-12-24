import { PageLoader } from "@orvistra/ui/app/loader";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Badge } from "@orvistra/ui/ui/badge";
import { Button } from "@orvistra/ui/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@orvistra/ui/ui/dropdown-menu";
import { Archive, Copy, Ellipsis, Trash2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@orvistra/ui/ui/dialog";
import { type ReactNode, useState } from "react";
import { useT } from "@/lib/i18n";
import { localText } from "../../shared/catalog-rules";
import type { Product, ProductMissing } from "../../shared/catalog.service";
import { LoadFailed } from "../../shared/load-failed";
import { ProductStateBadge } from "../../shared/product-state";
import { BuyerFieldsCard } from "./buyer-fields.card";
import { CategoriesCard } from "./categories.card";
import { DetailsCard } from "./details.card";
import { OptionsCard } from "./options.card";
import { ChangeError } from "../../shared/parts";
import { PicturesCard } from "./pictures.card";
import { SectionsCard } from "./sections.card";
import { SpecsCard } from "./specs.card";
import { useProduct, useProductActions } from "./use-product";
import { VariantsCard } from "./variants.card";

const MISSING_TEXT = { title: "catalog.missing.title", price: "catalog.missing.price", stock: "catalog.missing.stock" } as const satisfies Record<ProductMissing, string>;

/**
 * One product (commerce/catalog.md): its state and what it still needs, then its parts, each a
 * card of its own. The two parts that are forms (details, specs) are locked summaries, one open
 * at a time. An archived product is read, and changed only by restoring it. The links come from
 * the route. UI only; see useProduct.
 */
export function ProductPage({
  workspaceId,
  productId,
  leftBytes,
  back,
  settingsLink,
  websiteLink,
  team,
  onCopied,
  onDeleted,
}: {
  workspaceId: string;
  productId: string;
  /** The storage the account has left, for an upload from the picture picker; null when it has no limit. */
  leftBytes: number | null;
  back: (label: string) => ReactNode;
  settingsLink?: (label: string) => ReactNode;
  websiteLink?: (label: string) => ReactNode;
  /** The Store manager's card for this product. */
  team?: ReactNode;
  onCopied: (productId: string) => void;
  onDeleted: () => void;
}) {
  const { t } = useT();
  const { catalog, product, categories, specs, notFound } = useProduct(workspaceId, productId);
  const [open, setOpen] = useState<"details" | "specs" | null>(null);

  if (catalog.isError) return <LoadFailed error={catalog.error} what={t("catalog.loadFailed")} retry={() => void catalog.refetch()} websiteLink={websiteLink} />;
  if (notFound)
    return (
      <Alert>
        <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
          <span>{t("catalog.product.notFound")}</span>
          {back(t("catalog.product.back"))}
        </AlertDescription>
      </Alert>
    );
  if (product.isError) return <LoadFailed error={product.error} what={t("catalog.product.loadFailed")} retry={() => void product.refetch()} />;
  if (catalog.isPending || product.isPending) return <PageLoader label={t("catalog.product.loading")} />;

  const data = product.data;
  const languages = catalog.data.languages;
  const locked = data.archived;
  const part = (name: "details" | "specs") => ({ open: open === name, onOpen: (next: boolean) => setOpen(next ? name : null) });

  return (
    <div className="max-w-6xl space-y-6">
      <div>{back(t("catalog.product.back"))}</div>
      <ProductHeader workspaceId={workspaceId} product={data} onCopied={onCopied} onDeleted={onDeleted} />
      {/* What a shopper sees and buys, in the order they meet it; beside it, how the product is filed and what the team can do. */}
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 space-y-6">
          <DetailsCard workspaceId={workspaceId} product={data} languages={languages} locked={locked} {...part("details")} />
          <PicturesCard workspaceId={workspaceId} product={data} languages={languages} locked={locked} leftBytes={leftBytes} />
          <OptionsCard workspaceId={workspaceId} product={data} languages={languages} locked={locked} />
          <VariantsCard workspaceId={workspaceId} product={data} catalog={catalog.data} locked={locked} />
          <SectionsCard workspaceId={workspaceId} product={data} languages={languages} locked={locked} leftBytes={leftBytes} />
          <BuyerFieldsCard workspaceId={workspaceId} product={data} languages={languages} locked={locked} />
        </div>
        <div className="min-w-0 space-y-6">
          {team}
          <CategoriesCard workspaceId={workspaceId} product={data} categories={categories.data ?? []} locked={locked} settingsLink={settingsLink} />
          <SpecsCard workspaceId={workspaceId} product={data} specs={specs.data ?? []} languages={languages} locked={locked} settingsLink={settingsLink} {...part("specs")} />
        </div>
      </div>
    </div>
  );
}

/** The product's name and state, what it still needs before it can go on the store, and what can be done with it as a whole. */
function ProductHeader({ workspaceId, product, onCopied, onDeleted }: { workspaceId: string; product: Product; onCopied: (productId: string) => void; onDeleted: () => void }) {
  const { t, locale } = useT();
  const { act, remove } = useProductActions(workspaceId, product.id, onCopied, onDeleted);
  const [deleting, setDeleting] = useState(false);
  const busy = act.isPending || remove.isPending;
  const running = (action: string) => act.isPending && act.variables === action;
  const title = localText(product.title, locale) || t("catalog.untitled");
  const published = product.state === "published";

  return (
    <header className="space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-display text-2xl font-semibold">{title}</h1>
            <ProductStateBadge state={product.state} archived={product.archived} />
          </div>
          {/* One line on where the product stands; what it still needs is a short list beside it. */}
          {product.archived ? (
            <p className="max-w-prose text-sm text-muted-foreground">{t("catalog.product.archived")}</p>
          ) : product.missing.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
              <span>{t("catalog.missing.intro")}</span>
              <ul className="flex flex-wrap gap-1.5">
                {product.missing.map((missing) => (
                  <li key={missing}>
                    <Badge variant="warn">{t(MISSING_TEXT[missing])}</Badge>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="max-w-prose text-sm text-muted-foreground">{t(published ? "catalog.product.published" : "catalog.product.ready")}</p>
          )}
        </div>
        {/* The one step forward as a button; the rest of what can be done with the product, in a menu. */}
        <div className="flex shrink-0 items-center gap-2">
          {!product.archived && !published && (
            <Button size="sm" loading={running("publish")} disabled={busy || product.missing.length > 0} onClick={() => act.mutate("publish")}>
              {t("catalog.action.publish")}
            </Button>
          )}
          {!product.archived && published && (
            <Button variant="outline" size="sm" loading={running("unpublish")} disabled={busy} onClick={() => act.mutate("unpublish")}>
              {t("catalog.action.unpublish")}
            </Button>
          )}
          {product.archived && (
            <Button variant="outline" size="sm" loading={running("restore")} disabled={busy} onClick={() => act.mutate("restore")}>
              {t("catalog.action.restore")}
            </Button>
          )}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="icon-sm" loading={running("duplicate") || running("archive")} disabled={busy} aria-label={t("catalog.action.more")}>
                <Ellipsis aria-hidden />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => act.mutate("duplicate")}>
                <Copy aria-hidden />
                {t("catalog.action.duplicate")}
              </DropdownMenuItem>
              {!product.archived && (
                <DropdownMenuItem onSelect={() => act.mutate("archive")}>
                  <Archive aria-hidden />
                  {t("catalog.action.archive")}
                </DropdownMenuItem>
              )}
              <DropdownMenuItem variant="destructive" onSelect={() => setDeleting(true)}>
                <Trash2 aria-hidden />
                {t("catalog.action.delete")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
      <ChangeError error={act.error} />

      <Dialog open={deleting} onOpenChange={(next) => !next && !remove.isPending && setDeleting(false)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("catalog.delete.title", { name: title })}</DialogTitle>
            <DialogDescription>{t("catalog.delete.description")}</DialogDescription>
          </DialogHeader>
          <ChangeError error={remove.error} />
          <DialogFooter>
            <Button variant="outline" disabled={remove.isPending} onClick={() => setDeleting(false)}>
              {t("common.cancel")}
            </Button>
            <Button variant="destructive" loading={remove.isPending} onClick={() => remove.mutate()}>
              {t("catalog.delete.confirm")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </header>
  );
}
