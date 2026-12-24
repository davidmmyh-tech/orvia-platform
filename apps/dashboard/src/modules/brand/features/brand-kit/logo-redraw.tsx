import { useT } from "@/lib/i18n";
import { fileDownloadUrl } from "../../shared/brand.service";
import { FilePicture } from "../../shared/file-parts";
import { Button } from "@orvistra/ui/ui/button";
import type { useLogoRedraw } from "./use-brand";

const VERSIONS = ["main", "dark"] as const;

/**
 * What the Designer drew from the uploaded logo: the brand's two logos, each on the ground it is
 * for, in the brand already and there to download as a PNG. A version that was not made says why,
 * and the logo that was in its place stays. UI only; see useLogoRedraw.
 */
export function LogoRedrawResult({ workspaceId, redraw }: { workspaceId: string; redraw: ReturnType<typeof useLogoRedraw> }) {
  const { t } = useT();
  const { result } = redraw;
  if (!result) return null;
  return (
    <div className="space-y-3 rounded-lg bg-subtle p-4">
      <p role="status" className="text-sm font-semibold">
        {t("brand.redraw.done")}
      </p>
      <ul className="grid gap-4 sm:grid-cols-2">
        {VERSIONS.map((slot) => {
          const file = result[slot];
          const title = t(`brand.redraw.${slot}`);
          return (
            <li key={slot} className="space-y-2">
              <h3 className="text-sm font-medium">{title}</h3>
              {file ? (
                <>
                  <div className={`flex h-28 items-center justify-center rounded-lg border border-border p-3 ${slot === "dark" ? "bg-black" : "bg-white"}`}>
                    <FilePicture workspaceId={workspaceId} file={file} name={title} className="max-h-full max-w-full" />
                  </div>
                  <Button asChild variant="outline" size="sm">
                    <a href={fileDownloadUrl(workspaceId, file)} download aria-label={t("brand.redraw.download.label", { name: title })}>
                      {t("brand.redraw.download")}
                    </a>
                  </Button>
                </>
              ) : (
                <p className="text-[13px] text-muted-foreground">{t(`brand.redraw.missing.${result[`${slot}Missing`] ?? "failed"}`)}</p>
              )}
            </li>
          );
        })}
      </ul>
      <p className="text-[13px] text-muted-foreground">{t("brand.redraw.result", { credits: result.credits })}</p>
    </div>
  );
}
