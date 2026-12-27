import { Loader } from "@orvistra/ui/app/loader";
import { Button } from "@orvistra/ui/ui/button";
import { Monitor, Redo2, Smartphone, Undo2 } from "lucide-react";
import { type ReactNode, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { FileLibraryDialog } from "@/lib/files/file-library.dialog";
import { useFlag } from "@/lib/flags";
import { cn } from "@orvistra/ui/lib/utils";
import { useT } from "@/lib/i18n";
import { AskVideoDialog, useVideoPlace } from "@/modules/team";
import type { StoreSite } from "../../shared/site.service";
import { IconHint } from "../../shared/editor-bar";
import { AddPanel } from "./add-panel";
import type { Device } from "./canvas";
import { ElementPanel } from "./element-panel";
import { useCanvas } from "./use-canvas";
import { useStandIns } from "./use-choices";
import type { PageEditorState } from "./use-page-editor";
import type { Template } from "../../shared/template";

/**
 * One language's page on its canvas. It fills two places of the editor around it: the panel, with
 * what can be added or the choices of what is pressed, and the middle of the bar, with its tools.
 * UI only.
 */
export function CanvasArea({
  workspaceId,
  leftBytes,
  site,
  template,
  editor,
  panel,
  tools,
}: {
  workspaceId: string;
  leftBytes: number | null;
  site: StoreSite;
  template: Template;
  editor: PageEditorState;
  /** Where the panel's content and the tools go; null until they are on the page. */
  panel: HTMLElement | null;
  tools: HTMLElement | null;
}) {
  const { t } = useT();
  const source = editor.source ?? { html: "", css: "" };
  // What is on the canvas now, for the names of what its blocks show.
  const [html, setHtml] = useState(source.html);
  const [picking, setPicking] = useState(false);
  const [device, setDevice] = useState<Device>("desktop");
  const theme = useMemo(() => template.theme(site.settings, site.facts), [template, site]);
  const standIn = useStandIns(workspaceId, html, editor.language);
  const { setBox, canvas, failed, retry, element, history, typing, empty } = useCanvas({
    workspaceId,
    language: editor.language,
    source,
    theme,
    templateCss: template.customPage.css,
    standIn,
    onChange: (now) => {
      setHtml(now.html);
      editor.change(now);
    },
    onAskPicture: () => setPicking(true),
  });
  const show = (next: Device) => {
    setDevice(next);
    canvas?.device(next);
  };
  const tool = (
    label: string,
    icon: ReactNode,
    onClick: () => void,
    more: { disabled?: boolean; pressed?: boolean } = {},
  ) => (
    <IconHint label={label}>
      <Button
        type="button"
        variant={more.pressed ? "secondary" : "ghost"}
        size="icon-sm"
        aria-label={label}
        aria-pressed={more.pressed}
        disabled={!canvas || more.disabled}
        onClick={onClick}
      >
        {icon}
      </Button>
    </IconHint>
  );
  const file = element?.attributes["data-file"];
  /**
   * Asking the Videographer for the chosen video block (videos.md, "On the store"). The ask is the
   * block's while this canvas stands: the window can be closed, another element chosen, and the
   * block still says a video is being made for it. A page read again starts a new canvas, and the
   * video is then chosen from the files.
   */
  const videoBlock = element?.attributes["data-block"] === "video" ? element.id : null;
  const videosOpen = useFlag("ai_video");
  const videoPlace = useVideoPlace(workspaceId, videoBlock && `page:${videoBlock}`, "page");
  const [askingVideo, setAskingVideo] = useState<string | null>(null);
  return (
    <>
      {panel &&
        canvas &&
        createPortal(
          // A box of its own per view, so each starts at its top. `relative`: labels for screen readers stay within its scrolling.
          <section
            key={element?.id ?? ""}
            aria-label={t(element ? "pages.panel.element" : "pages.panel.add")}
            className="relative min-h-0 flex-1 animate-in overflow-y-auto p-5 duration-200 fade-in-0 motion-reduce:animate-none"
          >
            {element ? (
              <ElementPanel
                key={element.id}
                workspaceId={workspaceId}
                canvas={canvas}
                element={element}
                typing={typing}
                language={editor.language}
                onAskPicture={() => setPicking(true)}
                onAskVideo={() => setAskingVideo(element.id)}
                videoPending={videoPlace.pending}
                videoAskClosed={!videosOpen}
              />
            ) : (
              <AddPanel
                canvas={canvas}
                sections={template.customPage.sections}
                language={editor.language}
              />
            )}
          </section>,
          panel,
        )}
      {tools &&
        createPortal(
          <>
            {tool(
              t("pages.tool.undo"),
              <Undo2 aria-hidden className="rtl:-scale-x-100" />,
              () => canvas?.undo(),
              { disabled: !history.undo },
            )}
            {tool(
              t("pages.tool.redo"),
              <Redo2 aria-hidden className="rtl:-scale-x-100" />,
              () => canvas?.redo(),
              { disabled: !history.redo },
            )}
            <span aria-hidden className="mx-2 h-5 w-px bg-border" />
            {tool(t("pages.tool.desktop"), <Monitor aria-hidden />, () => show("desktop"), {
              pressed: device === "desktop",
            })}
            {tool(t("pages.tool.phone"), <Smartphone aria-hidden />, () => show("phone"), {
              pressed: device === "phone",
            })}
          </>,
          tools,
        )}
      <section aria-label={t("pages.canvas")} className="flex min-h-0 flex-1 flex-col p-2 lg:p-4">
        {/* The page as a sheet of its own; at a phone's width the library draws it narrower, on the ground. */}
        <div
          className={cn(
            "relative min-h-0 flex-1 overflow-hidden rounded-2xl border",
            device === "desktop" ? "border-border" : "border-transparent",
          )}
        >
          {/* The library fills this box and draws the page in a frame. Left to right: the page inside has its own direction. */}
          <div ref={setBox} dir="ltr" className="page-canvas absolute inset-0" />
          {canvas && empty && (
            <div className="pointer-events-none absolute inset-x-0 top-1/3 mx-auto max-w-sm rounded-2xl border border-border bg-card p-6 text-center">
              <p className="font-semibold">{t("pages.canvas.empty.title")}</p>
              <p className="mt-1 text-sm text-muted-foreground">{t("pages.canvas.empty.body")}</p>
            </div>
          )}
          {!canvas && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-subtle p-6">
              {failed ? (
                <>
                  <p role="alert">{t("pages.canvas.failed")}</p>
                  <Button variant="outline" size="sm" onClick={retry}>
                    {t("common.retry")}
                  </Button>
                </>
              ) : (
                <Loader label={t("pages.editor.loading")} />
              )}
            </div>
          )}
        </div>
      </section>
      <FileLibraryDialog
        open={picking}
        onOpenChange={setPicking}
        workspaceId={workspaceId}
        max={1}
        alreadyAdded={file ? [file] : []}
        leftBytes={leftBytes}
        onAdd={(files) => files[0] && canvas?.setAttribute("data-file", files[0].id)}
      />
      {/* Only while the block it was opened for is the one chosen: approving sets that block. */}
      {canvas && videoBlock !== null && askingVideo === videoBlock && (
        <AskVideoDialog
          workspaceId={workspaceId}
          leftBytes={leftBytes}
          place={videoPlace}
          approveNote={t("pages.video.approve")}
          onUse={(fileId) => {
            // The block shows the file now: the address it had is not kept beside it.
            canvas.setAttribute("data-host", null);
            canvas.setAttribute("data-video", null);
            canvas.setAttribute("data-file", fileId);
          }}
          onClose={() => setAskingVideo(null)}
        />
      )}
    </>
  );
}
