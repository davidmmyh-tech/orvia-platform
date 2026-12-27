import { Field, fieldAria, FormError } from "@orvistra/ui/app/form-field";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@orvistra/ui/ui/dialog";
import { Switch } from "@orvistra/ui/ui/switch";
import { Textarea } from "@orvistra/ui/ui/textarea";
import { ImagePlus, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { Controller } from "react-hook-form";
import { FileLibraryDialog } from "@/lib/files/file-library.dialog";
import { PictureTile } from "@/lib/files/picture-tile";
import { useT } from "@/lib/i18n";
import { type FillAssets, fillErrorKey, fillTotal, type FillValues, type PictureOffer } from "./fill.schema";
import { type FillCostState, useFillCost } from "../../shared/use-fill-cost";
import { type SiteFillState, useFillForm } from "./use-site-fill";

interface Props {
  /** The one group to write again, with its name in the page's language; null: the whole site. */
  group: { key: string; label: string } | null;
  /** The draft is made again: everything written anew. */
  fresh: boolean;
  /** A setting's place in words. */
  placeName: (path: string) => string;
  /** What may be asked of the Designer; null: there is no place for a picture. */
  pictures: PictureOffer | null;
  /** Whether the Videographer may be asked for the films the template is drawn around; null: it has none to ask for. */
  videos: { on: boolean } | null;
  /** What the run may make, listed before it is asked for. */
  assets: FillAssets;
  fill: Pick<SiteFillState, "start">;
  /** Saves what was typed in the editor before the run reads the site. */
  flush: () => Promise<void>;
  onClose: () => void;
  workspaceId: string;
  /** The room left for files; null: not known. */
  leftBytes: number | null;
}

/**
 * Asks the Web designer to draft the store's site from its brief (sites/fill.md): what it does,
 * that it uses credits, a list of what may be made that follows the switches, whether the Designer makes pictures and the Videographer the template's film too, and room for a note. Closes once the run is asked for; the editor then shows it
 * going. It cannot close while it asks. UI only; see useFillForm.
 */
export function FillDialog({ group, fresh, placeName, pictures, videos, assets, fill, flush, onClose, workspaceId, leftBytes }: Props) {
  const { t } = useT();
  const { form, submit, pending, asks, photos, setPhotos } = useFillForm(group?.key ?? null, fresh, pictures, videos, fill, flush, onClose);
  const { errors } = form.formState;
  const costs = useFillCost(workspaceId, group?.key ?? null, photos.length, fresh);
  const { cost } = costs;
  // The store shows no product with a photo: the film, or the picture in its place, is one picked here.
  const picksPhotos = videos !== null && (photos.length > 0 || cost?.videoError === "photo_missing");
  const films = asks.videos ? assets.videos : [];
  // The API knows which pictures are the team's own, to be drawn again.
  const drawn = asks.pictures ? (cost?.picturePlaces.map(placeName) ?? assets.pictures) : [];
  const hint = t("site.fill.note.hint");

  return (
    <Dialog open onOpenChange={(open) => !open && !pending && onClose()}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
        <form onSubmit={submit} noValidate className="space-y-5">
          <DialogHeader>
            <DialogTitle>
              {group ? t("site.fill.titleGroup", { group: group.label }) : t(fresh ? "site.fill.titleFresh" : "site.fill.title")}
            </DialogTitle>
            <DialogDescription>
              {t(group ? "site.fill.descriptionGroup" : fresh ? "site.fill.descriptionFresh" : "site.fill.description")}
            </DialogDescription>
          </DialogHeader>
          <Field
            id="site-fill-note"
            label={t("site.fill.note.label")}
            hint={hint}
            error={errors.note}
          >
            <Textarea
              {...fieldAria("site-fill-note", { hint, error: errors.note })}
              rows={3}
              {...form.register("note")}
            />
          </Field>
          {pictures && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-4">
                <label htmlFor="site-fill-pictures" className="text-sm font-medium">
                  {t("site.fill.pictures.label")}
                </label>
                <Controller
                  control={form.control}
                  name="pictures"
                  render={({ field }) => (
                    <Switch
                      id="site-fill-pictures"
                      aria-describedby="site-fill-pictures-hint"
                      checked={field.value}
                      onCheckedChange={field.onChange}
                    />
                  )}
                />
              </div>
              <p id="site-fill-pictures-hint" className="text-[13px] text-muted-foreground">
                {t(pictures.fresh ? "site.fill.pictures.fresh" : pictures.replaces ? "site.fill.pictures.replaces" : "site.fill.pictures.empty")}
              </p>
            </div>
          )}
          {videos && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-4">
                <label htmlFor="site-fill-videos" className="text-sm font-medium">
                  {t("site.fill.videos.label")}
                </label>
                <Controller
                  control={form.control}
                  name="videos"
                  render={({ field }) => (
                    <Switch
                      id="site-fill-videos"
                      aria-describedby="site-fill-videos-hint"
                      checked={field.value}
                      onCheckedChange={field.onChange}
                    />
                  )}
                />
              </div>
              <p id="site-fill-videos-hint" className="text-[13px] text-muted-foreground">
                {t(asks.videos ? "site.fill.videos.hint" : "site.fill.videos.still")}
              </p>
              {picksPhotos && <FilmPhotos workspaceId={workspaceId} leftBytes={leftBytes} max={cost?.photosMax ?? photos.length} photos={photos} film={asks.videos} onChange={setPhotos} />}
            </div>
          )}
          <section aria-labelledby="site-fill-assets" className="space-y-3 rounded-lg bg-subtle px-4 py-3 text-[13px]">
            <h3 id="site-fill-assets" className="text-sm font-medium">
              {t("site.fill.assets.title")}
            </h3>
            <ul className="space-y-2">
              {assets.texts > 0 && (
                <li>
                  <Asset label={t("site.fill.assets.texts", { count: assets.texts })} credits={cost?.texts} />
                </li>
              )}
              {drawn.length > 0 && (
                <li>
                  <Asset label={t("site.fill.assets.pictures", { count: drawn.length })} credits={cost?.pictures} />
                  <Places names={drawn} />
                </li>
              )}
              {films.length > 0 && (
                <li>
                  <Asset label={t(photos.length > 0 ? "site.fill.assets.videosPicked" : "site.fill.assets.videos", { count: films.length })} credits={cost?.videos} />
                  <Places names={films} />
                  {cost?.videoError && (
                    <p className="mt-1 text-destructive">
                      {cost.videoError === "photo_missing" ? t("site.fill.photos.missing") : `${t("site.fill.assets.noFilm")} ${t(fillErrorKey(cost.videoError))}`}
                    </p>
                  )}
                </li>
              )}
            </ul>
            <Total costs={costs} total={cost && fillTotal(cost, { pictures: drawn.length > 0, videos: films.length > 0 && !cost.videoError })} />
          </section>
          <Alert role="note" variant="warning">
            <TriangleAlert aria-hidden />
            <AlertDescription>
              {t(films.length > 0 ? "site.fill.assets.warningFilm" : "site.fill.assets.warning")}
            </AlertDescription>
          </Alert>
          <FormError error={errors.root} />
          <DialogFooter>
            <Button type="button" variant="outline" disabled={pending} onClick={onClose}>
              {t("common.cancel")}
            </Button>
            <Button type="submit" loading={pending}>
              {t("site.fill.start")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** The photos of the product a film is made from, or with no film the one shown in its place, picked from the workspace's files or uploaded there. */
function FilmPhotos({ workspaceId, leftBytes, max, photos, film, onChange }: { film: boolean; workspaceId: string; leftBytes: number | null; max: number; photos: FillValues["videoPhotos"]; onChange: (photos: FillValues["videoPhotos"]) => void }) {
  const { t } = useT();
  const [picking, setPicking] = useState(false);
  const room = max - photos.length;
  return (
    <section aria-labelledby="site-fill-photos" className="space-y-2 rounded-lg border border-border px-4 py-3">
      <h3 id="site-fill-photos" className="text-sm font-medium">
        {t("site.fill.photos.label")}
      </h3>
      <p className="text-[13px] text-muted-foreground">{t(film ? "site.fill.photos.hint" : "site.fill.photos.stillHint", { max })}</p>
      <ul className="flex flex-wrap items-center gap-2">
        {photos.map((photo) => (
          <li key={photo.id}>
            <PictureTile
              workspaceId={workspaceId}
              fileId={photo.id}
              name={photo.name}
              onRemove={() => onChange(photos.filter((each) => each.id !== photo.id))}
            />
          </li>
        ))}
        {room > 0 && (
          <li>
            <Button type="button" variant="outline" onClick={() => setPicking(true)}>
              <ImagePlus aria-hidden />
              {t("site.fill.photos.add")}
            </Button>
          </li>
        )}
      </ul>
      <FileLibraryDialog
        open={picking}
        onOpenChange={setPicking}
        workspaceId={workspaceId}
        max={room}
        alreadyAdded={photos.map((photo) => photo.id)}
        leftBytes={leftBytes}
        onAdd={(added) => onChange([...photos, ...added.map(({ id, name }) => ({ id, name }))].slice(0, max))}
      />
    </section>
  );
}

/** One kind of thing the run may make, and the most it may take. */
function Asset({ label, credits }: { label: string; credits: number | null | undefined }) {
  const { t } = useT();
  return (
    <span className="flex items-baseline justify-between gap-4">
      <span>{label}</span>
      {credits != null && (
        <span className="shrink-0 tabular-nums">{t("site.fill.cost.upTo", { credits })}</span>
      )}
    </span>
  );
}

/** What it may take in all: being worked out, not known, or the number. */
function Total({ costs, total }: { costs: FillCostState; total: number | null }) {
  const { t } = useT();
  return (
    <div role="status" className="border-t border-border pt-3">
      {costs.loading ? (
        <p className="text-muted-foreground">{t("site.fill.cost.loading")}</p>
      ) : costs.failed ? (
        <p className="flex items-center justify-between gap-4">
          {t("site.fill.cost.failed")}
          <Button type="button" variant="outline" size="sm" onClick={costs.retry}>
            {t("common.retry")}
          </Button>
        </p>
      ) : total === null ? (
        <p>{t("site.fill.cost.unknown")}</p>
      ) : (
        <>
          <p className="flex items-baseline justify-between gap-4 text-sm font-medium">
            <span>{t("site.fill.cost.total")}</span>
            <span className="tabular-nums">{t("site.fill.cost.upTo", { credits: total })}</span>
          </p>
          <p className="mt-1 text-muted-foreground">{t("site.fill.cost.hint")}</p>
        </>
      )}
    </div>
  );
}

/** Where each of them would go. */
function Places({ names }: { names: string[] }) {
  return (
    <ul className="mt-1 list-disc ps-5 text-muted-foreground">
      {names.map((name) => (
        <li key={name}>{name}</li>
      ))}
    </ul>
  );
}
