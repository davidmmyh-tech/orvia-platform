import { cn } from "@orvistra/ui/lib/utils";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@orvistra/ui/ui/select";

import type { PreviewPlace } from "@orvistra/templates";

import type { ReactNode } from "react";
import { useT } from "@/lib/i18n";
import { type EditorPanel, OpenPreview, PanelToggle } from "../../shared/editor-bar";
import { PLACE_LABEL } from "./place-labels";

/**
 * The editor's one bar (sites/editor.md, "The screen"): the way out, the settings shown or hidden,
 * the page the preview shows, and the preview in a tab of its own. Everything else is in the
 * settings panel. UI only.
 */
export function EditorHeader({
  back,
  panel,
  shownPage,
  places,
  onPlace,
  previewUrl,
}: {
  back: ReactNode;
  /** The settings panel, for those who edit; null for a member, who has none. */
  panel: EditorPanel | null;
  shownPage: string | null;
  places: PreviewPlace[];
  onPlace: (place: PreviewPlace) => void;
  previewUrl: string | undefined;
}) {
  const { t } = useT();

  return (
    <header className="flex min-h-14 flex-wrap items-center gap-x-3 gap-y-2 border-b border-border bg-card px-3 py-2">
      <div className="flex min-w-0 flex-1 items-center gap-1">
        {back}
        {panel && (
          <PanelToggle
            panel={panel}
            label={t(panel.open ? "site.editor.panel.hide" : "site.editor.panel.show")}
            inWords
          />
        )}
        <div className="min-w-0 ps-2">
          <h1 className="truncate font-display text-base font-semibold">
            {t("site.editor.title")}
          </h1>
          {!panel && (
            <p className="text-[13px] text-muted-foreground">{t("site.editor.readOnly")}</p>
          )}
        </div>
      </div>
      {/* On a small screen the picker has a row of its own, and only while the store is on the screen. */}
      {places.length > 0 && (
        <div className={cn("max-lg:order-last max-lg:w-full", panel?.open && "max-lg:hidden")}>
          <PlacePicker shown={shownPage} places={places} onPick={onPlace} />
        </div>
      )}
      <div className="flex justify-end lg:flex-1">
        {previewUrl && <OpenPreview href={previewUrl} label={t("site.editor.preview.open")} />}
      </div>
    </header>
  );
}

/**
 * Which page of the store the preview shows, and a way to any other (sites/editor.md, "Every
 * page"): the pages are the ones the preview says it has, as the editor knows no template. A page
 * with no place of its own (a custom page, one reached by a link) shows as "Another page".
 */
function PlacePicker({
  shown,
  places,
  onPick,
}: {
  shown: string | null;
  places: PreviewPlace[];
  onPick: (place: PreviewPlace) => void;
}) {
  const { t } = useT();
  const current = places.find((place) => place === shown) ?? "";
  return (
    <Select value={current} onValueChange={(value) => onPick(value as PreviewPlace)}>
      <SelectTrigger size="sm" aria-label={t("site.editor.place.label")} className="w-full lg:w-56">
        <SelectValue placeholder={t("site.editor.place.other")} />
      </SelectTrigger>
      <SelectContent>
        {places.map((place) => (
          <SelectItem key={place} value={place}>
            {t(PLACE_LABEL[place])}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
