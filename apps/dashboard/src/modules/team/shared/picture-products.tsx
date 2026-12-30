import { Button } from "@orvistra/ui/ui/button";
import { Input } from "@orvistra/ui/ui/input";
import { ImagePlus, Pencil, Plus, Trash2 } from "lucide-react";
import { useId, useState } from "react";
import { FileLibraryDialog } from "@/lib/files/file-library.dialog";
import { PictureTile } from "@/lib/files/picture-tile";
import { useT } from "@/lib/i18n";
import { PICTURE_PRODUCTS_MAX, type PictureProduct, PRODUCT_NAME_MAX, SCENE_PHOTOS_MAX } from "./brief";

/**
 * The products one picture shows, one or several together, each with its own photos
 * (plan-and-tasks.md, The Designer's pictures): summary rows, opened one at a time. A product with
 * no photo says it will not be shown. Controlled; UI only.
 */
export function PictureProductsEditor({ workspaceId, products, onChange, library, disabled = false }: { workspaceId: string; products: PictureProduct[]; onChange: (next: PictureProduct[]) => void; library?: { leftBytes: number | null }; disabled?: boolean }) {
  const { t } = useT();
  const id = useId();
  const [open, setOpen] = useState<number | null>(null);
  const [picking, setPicking] = useState(false);
  const set = (at: number, next: PictureProduct) => onChange(products.map((product, index) => (index === at ? next : product)));
  const opened = open === null ? undefined : products[open];
  return (
    <section aria-labelledby={`${id}-title`} className="space-y-1.5">
      <p id={`${id}-title`} className="text-[13px] font-medium">
        {t("team.brief.products")}
      </p>
      <p className="text-[13px] text-muted-foreground">{t("team.brief.products.hint", { max: String(PICTURE_PRODUCTS_MAX) })}</p>
      {products.length > 0 && (
        <ul aria-labelledby={`${id}-title`} className="space-y-2">
          {products.map((product, index) => {
            const n = String(index + 1);
            return (
              <li key={index} className="space-y-3 rounded-lg border bg-subtle p-2">
                <div className="flex items-center gap-2">
                  <span className="min-w-0 flex-1">
                    <span dir="auto" className="line-clamp-1 text-sm">
                      {product.name || t("team.brief.product.n", { n })}
                    </span>
                    <span className="block text-[13px] text-muted-foreground">{product.photos.length > 0 ? t("team.brief.picture.photos", { count: String(product.photos.length) }) : t("team.brief.product.noPhoto")}</span>
                  </span>
                  <Button type="button" variant="ghost" size="icon-sm" disabled={disabled} aria-expanded={open === index} aria-label={t("team.brief.product.edit", { n })} onClick={() => setOpen(open === index ? null : index)}>
                    <Pencil aria-hidden />
                  </Button>
                  <Button type="button" variant="ghost" size="icon-sm" disabled={disabled} aria-label={t("team.brief.product.remove", { n })} onClick={() => { onChange(products.filter((_, at) => at !== index)); setOpen(null); }}>
                    <Trash2 aria-hidden />
                  </Button>
                </div>
                {open === index && (
                  <div role="group" aria-label={t("team.brief.product.n", { n })} className="space-y-3 border-t pt-3">
                    <div className="space-y-1.5">
                      <label htmlFor={`${id}-${n}-name`} className="text-[13px] font-medium">
                        {t("team.brief.product.name")}
                      </label>
                      <Input id={`${id}-${n}-name`} dir="auto" maxLength={PRODUCT_NAME_MAX} disabled={disabled} value={product.name ?? ""} onChange={(event) => set(index, { ...product, name: event.target.value || null })} />
                    </div>
                    <div className="space-y-1.5">
                      <p className="text-[13px] font-medium">{t("team.brief.photos")}</p>
                      <p className="text-[13px] text-muted-foreground">{t("team.brief.photos.hint")}</p>
                      {product.photos.length > 0 && (
                        <ul aria-label={t("team.brief.photos")} className="flex flex-wrap gap-2">
                          {product.photos.map((fileId, at) => (
                            <li key={fileId}>
                              <PictureTile workspaceId={workspaceId} fileId={fileId} name={t("team.product.photo", { n: String(at + 1) })} className="size-12" onRemove={() => set(index, { ...product, photos: product.photos.filter((each) => each !== fileId) })} />
                            </li>
                          ))}
                        </ul>
                      )}
                      {library && (
                        <Button type="button" variant="outline" size="sm" disabled={disabled || product.photos.length >= SCENE_PHOTOS_MAX} onClick={() => setPicking(true)}>
                          <ImagePlus aria-hidden />
                          {t("team.product.photos.add")}
                        </Button>
                      )}
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {library && (
        <>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={disabled || products.length >= PICTURE_PRODUCTS_MAX}
            onClick={() => {
              onChange([...products, { name: null, photos: [] }]);
              setOpen(products.length);
            }}
          >
            <Plus aria-hidden />
            {t("team.brief.products.add")}
          </Button>
          <FileLibraryDialog
            open={picking}
            onOpenChange={setPicking}
            workspaceId={workspaceId}
            max={Math.max(SCENE_PHOTOS_MAX - (opened?.photos.length ?? 0), 1)}
            alreadyAdded={opened?.photos ?? []}
            leftBytes={library.leftBytes}
            onAdd={(added) => open !== null && opened && set(open, { ...opened, photos: [...new Set([...opened.photos, ...added.map((file) => file.id)])].slice(0, SCENE_PHOTOS_MAX) })}
          />
        </>
      )}
    </section>
  );
}
