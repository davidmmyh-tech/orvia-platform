import { Badge } from "@orvistra/ui/ui/badge";
import { Button } from "@orvistra/ui/ui/button";
import { TextField } from "@orvistra/ui/app/form-field";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@orvistra/ui/ui/dialog";
import { ArrowLeft, ArrowRight, Captions } from "lucide-react";
import { useState } from "react";
import { FileLibraryDialog } from "@/lib/files/file-library.dialog";
import { PictureTile } from "@/lib/files/picture-tile";
import { useT } from "@/lib/i18n";
import { moved } from "../../shared/catalog-rules";
import type { Product, StoreLanguage } from "../../shared/catalog.service";
import type { AltValues } from "./product.schema";
import { ChangeError, Part } from "../../shared/parts";
import { useAltForm, useProductPatch } from "./use-product";

/** Mirrors the API's `MAX_PICTURES`; the API checks again. */
const MAX_PICTURES = 12;

/**
 * A product's pictures, in order: the first is its cover. Chosen from the workspace's files or
 * uploaded there; each change is saved at once. UI only; see useProductPatch.
 */
export function PicturesCard({ workspaceId, product, languages, locked, leftBytes }: { workspaceId: string; product: Product; languages: readonly StoreLanguage[]; locked: boolean; leftBytes: number | null }) {
  const { t } = useT();
  const patch = useProductPatch(workspaceId, product.id);
  const [choosing, setChoosing] = useState(false);
  const [describing, setDescribing] = useState<string | null>(null);
  const { pictures } = product;
  const save = (next: Product["pictures"]) => patch.mutate({ pictures: next.map((picture) => ({ fileId: picture.fileId, alt: picture.alt })) });
  const busy = patch.isPending;
  const room = MAX_PICTURES - pictures.length;
  const described = pictures.find((picture) => picture.fileId === describing);

  return (
    <Part
      id="product-pictures"
      title={t("catalog.pictures.title")}
      intro={t("catalog.pictures.intro", { max: MAX_PICTURES })}
      action={
        !locked && (
          <Button variant="outline" size="sm" disabled={room <= 0 || busy} onClick={() => setChoosing(true)}>
            {t("catalog.pictures.add")}
          </Button>
        )
      }
    >
      {pictures.length === 0 ? (
        <p className="text-muted-foreground">{t("catalog.pictures.empty")}</p>
      ) : (
        <ul className="flex flex-wrap gap-4" aria-busy={busy}>
          {pictures.map((picture, at) => {
            const name = t("catalog.pictures.nth", { n: at + 1 });
            return (
              <li key={picture.fileId} className="space-y-1.5">
                <div className="relative">
                  <PictureTile workspaceId={workspaceId} fileId={picture.fileId} name={name} className="size-24" onRemove={locked || busy ? undefined : () => save(pictures.filter((one) => one.fileId !== picture.fileId))} />
                  {at === 0 && (
                    <Badge variant="info" className="absolute start-1 bottom-1">
                      {t("catalog.pictures.cover")}
                    </Badge>
                  )}
                </div>
                {!locked && (
                  <div className="flex justify-center gap-1">
                    <Button type="button" variant="ghost" size="icon-sm" disabled={busy} aria-label={t("catalog.pictures.describe", { name })} onClick={() => setDescribing(picture.fileId)}>
                      <Captions aria-hidden />
                    </Button>
                    <Button type="button" variant="ghost" size="icon-sm" disabled={at === 0 || busy || pictures.length === 1} aria-label={t("catalog.pictures.earlier", { name })} onClick={() => save(moved(pictures, at, -1))}>
                      <ArrowLeft aria-hidden className="rtl:rotate-180" />
                    </Button>
                    <Button type="button" variant="ghost" size="icon-sm" disabled={at === pictures.length - 1 || busy} aria-label={t("catalog.pictures.later", { name })} onClick={() => save(moved(pictures, at, 1))}>
                      <ArrowRight aria-hidden className="rtl:rotate-180" />
                    </Button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <ChangeError error={described ? null : patch.error} />
      <Dialog open={described !== undefined} onOpenChange={(next) => !next && !busy && setDescribing(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("catalog.pictures.alt.title")}</DialogTitle>
            <DialogDescription>{t("catalog.pictures.alt.description")}</DialogDescription>
          </DialogHeader>
          {described && (
            <AltForm
              key={described.fileId}
              alt={described.alt}
              languages={languages}
              pending={busy}
              error={patch.error}
              onCancel={() => setDescribing(null)}
              onDone={(alt) => patch.mutate({ pictures: pictures.map((picture) => ({ fileId: picture.fileId, alt: picture.fileId === described.fileId ? alt : picture.alt })) }, { onSuccess: () => setDescribing(null) })}
            />
          )}
        </DialogContent>
      </Dialog>
      <FileLibraryDialog
        open={choosing}
        onOpenChange={setChoosing}
        workspaceId={workspaceId}
        max={Math.max(room, 0)}
        alreadyAdded={pictures.map((picture) => picture.fileId)}
        leftBytes={leftBytes}
        onAdd={(files) => save([...pictures, ...files.map((file) => ({ fileId: file.id, alt: { en: "", ar: "" } }))])}
      />
    </Part>
  );
}

function AltForm({ alt, languages, pending, error, onCancel, onDone }: { alt: AltValues; languages: readonly StoreLanguage[]; pending: boolean; error: unknown; onCancel: () => void; onDone: (alt: AltValues) => void }) {
  const { t } = useT();
  const form = useAltForm(alt);
  const { errors } = form.formState;
  return (
    <form className="space-y-4" onSubmit={form.handleSubmit(onDone)} noValidate>
      {languages.map((language) => (
        <TextField key={language} id={`picture-alt-${language}`} label={t(`catalog.pictures.alt.${language}`)} dir={language === "ar" ? "rtl" : "ltr"} autoComplete="off" error={errors[language]} {...form.register(language)} />
      ))}
      <ChangeError error={error} />
      <DialogFooter>
        <Button type="button" variant="outline" disabled={pending} onClick={onCancel}>
          {t("common.cancel")}
        </Button>
        <Button type="submit" loading={pending}>
          {t("catalog.done")}
        </Button>
      </DialogFooter>
    </form>
  );
}
