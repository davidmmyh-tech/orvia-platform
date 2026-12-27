import { Badge } from "@orvistra/ui/ui/badge";
import { Button } from "@orvistra/ui/ui/button";
import { Settings2 } from "lucide-react";
import { cn } from "@orvistra/ui/lib/utils";
import type { ReactNode } from "react";
import { useT } from "@/lib/i18n";
import { type EditorPanel, IconHint, OpenPreview, PanelToggle } from "../../shared/editor-bar";
import { PAGE_STATE_TONE } from "../../shared/page-state";
import type { PageEditorState } from "./use-page-editor";

/**
 * The page editor's one bar (sites/custom-pages.md, "The editor"): the way out, the panel shown or
 * hidden, the page's name and state, the canvas's own tools in the middle, then the preview, the
 * page's settings and Publish. UI only.
 */
export function PageEditorHeader({
  back,
  panel,
  editor,
  writing,
  toolsRef,
  onSettings,
}: {
  back: ReactNode;
  /** The panel beside the canvas; null when there is none (a member, or while the page is written). */
  panel: EditorPanel | null;
  editor: PageEditorState;
  /** The Web designer is writing the page: nothing is changed or published meanwhile. */
  writing: boolean;
  /** Where the canvas puts its tools. */
  toolsRef: (element: HTMLElement | null) => void;
  onSettings: () => void;
}) {
  const { t, locale } = useT();
  const { status, publish } = editor;
  const editing = status.canEdit && !writing;
  return (
    <header className="flex min-h-14 flex-wrap items-center gap-x-3 gap-y-2 border-b border-border bg-card px-3 py-2">
      {/* On a phone an editable page's name goes to the second row, beside the canvas's tools. */}
      <div className={cn("flex min-w-0 flex-1 items-center gap-1", editing && "max-sm:contents")}>
        {back}
        {panel && (
          <PanelToggle
            panel={panel}
            label={t(panel.open ? "pages.panel.hide" : "pages.panel.show")}
          />
        )}
        <div
          className={cn(
            "min-w-0 ps-2",
            editing && "max-sm:order-last max-sm:flex-1 max-sm:basis-2/5",
          )}
        >
          <div
            className={cn(
              "flex items-center gap-2",
              editing && "max-sm:flex-col max-sm:items-start max-sm:gap-1",
            )}
          >
            <h1 className="max-w-full truncate font-display text-base font-semibold" dir="auto">
              {status.title[locale] || status.title.en || status.title.ar}
            </h1>
            <Badge variant={PAGE_STATE_TONE[status.state]} className="shrink-0">
              {t(`pages.state.${status.state}`)}
            </Badge>
          </div>
          {/* A save that failed is also said above the page, so on a phone this line is not needed. */}
          <p
            role="status"
            className={cn(
              "truncate text-[13px] text-muted-foreground",
              editing && "max-sm:sr-only",
            )}
          >
            {t(
              !status.canEdit
                ? "pages.editor.readOnly"
                : writing
                  ? "pages.designer.writing"
                  : `pages.editor.${editor.saveState}`,
            )}
          </p>
        </div>
      </div>
      {/* Under the rest on a small screen, gone while there is no canvas. */}
      <div
        ref={toolsRef}
        className="flex items-center justify-center gap-1 empty:hidden max-lg:order-last sm:max-lg:w-full"
      />
      <div className="ms-auto flex items-center justify-end gap-1 lg:flex-1">
        {editor.previewHref && (
          <OpenPreview
            href={editor.previewHref}
            label={t("pages.editor.preview")}
            onOpen={() => void editor.flush()}
          />
        )}
        {editing && (
          <>
            <IconHint label={t("pages.settings.open")}>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={t("pages.settings.open")}
                onClick={onSettings}
              >
                <Settings2 aria-hidden className="size-[18px]" />
              </Button>
            </IconHint>
            <Button
              size="sm"
              className="ms-2"
              loading={publish.isPending && publish.variables === "public"}
              disabled={
                status.state === "public" && editor.saveState === "saved" && !editor.waiting
              }
              onClick={() => publish.mutate("public")}
            >
              {t("pages.publish")}
            </Button>
          </>
        )}
      </div>
    </header>
  );
}
