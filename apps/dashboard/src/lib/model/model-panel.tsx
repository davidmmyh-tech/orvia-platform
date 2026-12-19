import { Loader } from "@orvistra/ui/app/loader";
import { Button } from "@orvistra/ui/ui/button";
import { useQuery } from "@tanstack/react-query";
import { Pause, Play, RefreshCw, RotateCcw, RotateCw, ZoomIn, ZoomOut } from "lucide-react";
import { lazy, type ReactNode, Suspense, useRef, useState } from "react";
import { useT } from "@/lib/i18n";
import { modelQuery } from "./load-model";
import type { StageHandle } from "./model-stage";

/** Three.js is large: the stage is fetched only when a model is shown. */
const ModelStage = lazy(() => import("./model-stage"));

/** Whether this browser can draw a model. */
const canDraw = () => typeof window !== "undefined" && typeof WebGL2RenderingContext !== "undefined";

/** A quarter turn takes four presses. */
const TURN = Math.PI / 8;

/** One move of the view, as a button: the same as dragging or scrolling, for the keyboard and for precision. */
function ViewButton({ label, disabled, pressed, onClick, children }: { label: string; disabled: boolean; pressed?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <Button type="button" variant="outline" size="icon-sm" disabled={disabled} aria-pressed={pressed} aria-label={label} title={label} onClick={onClick}>
      {children}
    </Button>
  );
}

/**
 * A 3D model to look at (team-roles.md, The Product designer): a stage the person turns and
 * zooms by dragging, scrolling or pinching, with the same moves as buttons. The stage keeps its
 * place and size while the model loads, fails or cannot be drawn. `url` is the model's file.
 * Downloading is the Files page's (ModelDownloadMenu).
 */
export function ModelPanel({ url, label }: { url: string; label: string }) {
  const { t } = useT();
  const drawn = canDraw();
  const model = useQuery({ ...modelQuery(url), enabled: drawn });
  const stage = useRef<StageHandle>(null);
  const [turning, setTurning] = useState(false);
  const ready = model.isSuccess;


  return (
    <div className="space-y-3">
      {/* dir: a picture, laid out the same in every language. The box is the same in every state. */}
      <div dir="ltr" className="relative aspect-[4/3] w-full overflow-hidden rounded-xl border bg-subtle">
        {!drawn ? (
          <p dir="auto" className="flex h-full items-center justify-center px-6 text-center text-[13px] text-muted-foreground">
            {t("model.cannotDraw")}
          </p>
        ) : model.isPending ? (
          <div className="flex h-full items-center justify-center">
            <Loader label={t("model.loading")} />
          </div>
        ) : model.isError ? (
          <div dir="auto" className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center">
            <p role="alert" className="text-[13px] font-semibold text-error">
              {t("model.loadFailed")}
            </p>
            <Button type="button" variant="outline" size="sm" onClick={() => void model.refetch()}>
              {t("model.retry")}
            </Button>
          </div>
        ) : (
          <Suspense
            fallback={
              <div className="flex h-full items-center justify-center">
                <Loader label={t("model.loading")} />
              </div>
            }
          >
            <ModelStage ref={stage} scene={model.data.scene} turning={turning} label={label} />
          </Suspense>
        )}
      </div>

      {/* The same height with and without the buttons. */}
      <div className="flex min-h-9 flex-wrap items-center justify-between gap-2">
        {drawn && (
          <div role="group" aria-label={t("model.view")} className="flex flex-wrap items-center gap-1.5">
            <ViewButton label={t("model.turnLeft")} disabled={!ready} onClick={() => stage.current?.turn(-TURN)}>
              <RotateCcw aria-hidden />
            </ViewButton>
            <ViewButton label={t("model.turnRight")} disabled={!ready} onClick={() => stage.current?.turn(TURN)}>
              <RotateCw aria-hidden />
            </ViewButton>
            <ViewButton label={t("model.zoomIn")} disabled={!ready} onClick={() => stage.current?.zoom(0.8)}>
              <ZoomIn aria-hidden />
            </ViewButton>
            <ViewButton label={t("model.zoomOut")} disabled={!ready} onClick={() => stage.current?.zoom(1.25)}>
              <ZoomOut aria-hidden />
            </ViewButton>
            <ViewButton label={t("model.spin")} disabled={!ready} pressed={turning} onClick={() => setTurning((now) => !now)}>
              {turning ? <Pause aria-hidden /> : <Play aria-hidden />}
            </ViewButton>
            <ViewButton
              label={t("model.reset")}
              disabled={!ready}
              onClick={() => {
                setTurning(false);
                stage.current?.reset();
              }}
            >
              <RefreshCw aria-hidden />
            </ViewButton>
          </div>
        )}
        {drawn && <p className="text-[13px] text-muted-foreground">{t("model.hint")}</p>}
      </div>
    </div>
  );
}
