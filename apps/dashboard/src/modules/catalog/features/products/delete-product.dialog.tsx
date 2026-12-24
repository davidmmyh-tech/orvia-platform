import { Button } from "@orvistra/ui/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@orvistra/ui/ui/dialog";
import { useT } from "@/lib/i18n";
import { ChangeError } from "../../shared/parts";
import type { useDeleteProduct } from "./use-products";

/**
 * Deleting a product from its row in the list, after a confirmation. A product the API will not
 * delete (orders name it) says why here, and stays. UI only; see useDeleteProduct.
 */
export function DeleteProductDialog({ remove }: { remove: ReturnType<typeof useDeleteProduct> }) {
  const { t } = useT();
  return (
    <Dialog open={remove.asked !== null} onOpenChange={(next) => !next && remove.cancel()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("catalog.delete.title", { name: remove.asked?.title ?? "" })}</DialogTitle>
          <DialogDescription>{t("catalog.delete.description")}</DialogDescription>
        </DialogHeader>
        <ChangeError error={remove.error} />
        <DialogFooter>
          <Button variant="outline" disabled={remove.pending} onClick={remove.cancel}>
            {t("common.cancel")}
          </Button>
          <Button variant="destructive" loading={remove.pending} onClick={remove.confirm}>
            {t("catalog.delete.confirm")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
