import { FormError, TextField } from "@orvistra/ui/app/form-field";
import { Button } from "@orvistra/ui/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@orvistra/ui/ui/dialog";
import { useT } from "@/lib/i18n";
import type { StoreLanguage } from "../../shared/catalog.service";
import { useNewProduct } from "./use-products";

/**
 * A new product: its title in the store's languages (one is enough), then its own page, where the
 * rest is added. It starts as a draft. UI only; see useNewProduct.
 */
export function NewProductDialog({ workspaceId, languages, open, onOpenChange, onCreated }: { workspaceId: string; languages: readonly StoreLanguage[]; open: boolean; onOpenChange: (open: boolean) => void; onCreated: (productId: string) => void }) {
  const { t } = useT();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("catalog.new.title")}</DialogTitle>
          <DialogDescription>{t("catalog.new.description")}</DialogDescription>
        </DialogHeader>
        {/* Mounted with the dialog, so it opens empty each time. */}
        <NewProductForm workspaceId={workspaceId} languages={languages} onCancel={() => onOpenChange(false)} onCreated={onCreated} />
      </DialogContent>
    </Dialog>
  );
}

function NewProductForm({ workspaceId, languages, onCancel, onCreated }: { workspaceId: string; languages: readonly StoreLanguage[]; onCancel: () => void; onCreated: (productId: string) => void }) {
  const { t } = useT();
  const { form, submit, pending } = useNewProduct(workspaceId, onCreated);
  const { errors } = form.formState;
  return (
    <form className="space-y-4" onSubmit={submit} noValidate>
      {languages.map((language) => (
        <TextField key={language} id={`new-product-${language}`} label={t(`catalog.field.title.${language}`)} dir={language === "ar" ? "rtl" : "ltr"} autoComplete="off" error={errors[language]} {...form.register(language)} />
      ))}
      <FormError error={errors.root} />
      <DialogFooter>
        <Button type="button" variant="outline" disabled={pending} onClick={onCancel}>
          {t("common.cancel")}
        </Button>
        <Button type="submit" loading={pending}>
          {t("catalog.new.submit")}
        </Button>
      </DialogFooter>
    </form>
  );
}
