import { errorKeyOf } from "@orvistra/api-client/form";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@orvistra/ui/ui/card";
import { useState } from "react";
import { useT } from "@/lib/i18n";
import type { Brand } from "../../shared/brand.service";
import { FilePicture, UploadZone } from "../../shared/file-parts";
import { LogoIdentityResult } from "./logo-identity";
import { LogoRedrawResult } from "./logo-redraw";
import { useLogoIdentity, useLogoRedraw } from "./use-brand";

type Panel = "replace" | "identity" | "redraw" | null;

/**
 * The one place for the logo, on the page. On an empty kit it is all there is: the colours and the
 * fonts are set from the logo dropped here, and the person then reads the kit and changes or adds
 * what they like ("Set it up yourself" opens the kit empty instead). After, it is one quiet row
 * above the kit: the logo and what can be done again from it (another logo, its colours and fonts
 * in one click, the Designer's redraw), with one result at a time under the row. UI only; see
 * useLogoIdentity and useLogoRedraw.
 */
export function BrandStart({
  workspaceId,
  leftBytes,
  brand,
  started,
  onByHand,
}: {
  workspaceId: string;
  leftBytes: number | null;
  brand: Brand;
  /** The kit is shown below: this is doing it again. */
  started: boolean;
  onByHand: () => void;
}) {
  const { t } = useT();
  const [panel, setPanel] = useState<Panel>(null);
  // A first logo fills the identity by itself, and its result shows here.
  const identity = useLogoIdentity(workspaceId, brand, () => setPanel("identity"));
  const redraw = useLogoRedraw(workspaceId);
  // The logo the person gave: its own place, which the brand's two logos are drawn from.
  const logo = brand.logos.uploaded ?? brand.logos.main;
  const busy = identity.running || redraw.drawing;

  if (!logo)
    return (
      <Card>
        <CardHeader>
          <CardTitle>
            <h2 id="brand-start-title" className="text-lg font-semibold">
              {t("brand.start.title")}
            </h2>
          </CardTitle>
          <CardDescription>{t("brand.start.body")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <UploadZone id="brand-start-logo" workspaceId={workspaceId} leftBytes={leftBytes} fields={{ kind: "logo", slot: "uploaded" }} labelledBy="brand-start-title" />
          {!started && (
            <div className="flex justify-end">
              <Button type="button" variant="ghost" onClick={onByHand}>
                {t("brand.start.byHand")}
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    );

  const show = (next: Exclude<Panel, null>, run?: () => void) => () => {
    setPanel(next === "replace" && panel === "replace" ? null : next);
    run?.();
  };
  return (
    <Card>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex size-16 shrink-0 items-center justify-center rounded-lg border border-border bg-white p-2">
            <FilePicture workspaceId={workspaceId} file={logo} name={t("brand.start.logo")} className="max-h-full max-w-full" />
          </div>
          <div className="min-w-0 flex-1 space-y-1">
            <h2 id="brand-start-title" className="text-lg font-semibold">
              {t("brand.start.title.has")}
            </h2>
            <p className="text-[13px] text-muted-foreground">{t("brand.start.body.has")}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" loading={identity.running} disabled={busy && !identity.running} onClick={show("identity", identity.run)}>
            {t("brand.identity.submit")}
          </Button>
          {brand.redraw === "open" && (
            <Button type="button" variant="outline" size="sm" loading={redraw.drawing} disabled={busy && !redraw.drawing} onClick={show("redraw", redraw.draw)}>
              {t(redraw.result ? "brand.redraw.again" : "brand.redraw.submit")}
            </Button>
          )}
          <Button type="button" variant="ghost" size="sm" disabled={busy} aria-expanded={panel === "replace"} onClick={show("replace")}>
            {t("brand.start.replace")}
          </Button>
        </div>

        {/* One result at a time, under the row. */}
        {panel === "replace" && (
          <UploadZone id="brand-start-logo" workspaceId={workspaceId} leftBytes={leftBytes} fields={{ kind: "logo", slot: "uploaded" }} labelledBy="brand-start-title" onDone={() => setPanel(null)} />
        )}
        {panel === "identity" && identity.running && (
          <p role="status" className="text-[13px] font-semibold">
            {t("brand.identity.running")}
          </p>
        )}
        {panel === "identity" && !identity.running && identity.error != null && (
          <Alert variant="destructive">
            <AlertDescription>{t(errorKeyOf(identity.error))}</AlertDescription>
          </Alert>
        )}
        {panel === "identity" && !identity.running && <LogoIdentityResult identity={identity} />}
        {panel === "redraw" && redraw.drawing && (
          <p role="status" className="text-[13px] font-semibold">
            {t("brand.redraw.running")}
          </p>
        )}
        {panel === "redraw" && !redraw.drawing && redraw.error != null && (
          <Alert variant="destructive">
            <AlertDescription>{t(errorKeyOf(redraw.error))}</AlertDescription>
          </Alert>
        )}
        {panel === "redraw" && !redraw.drawing && <LogoRedrawResult workspaceId={workspaceId} redraw={redraw} />}
      </CardContent>
    </Card>
  );
}
