import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@orvistra/ui/ui/card";
import type { ReactNode } from "react";
import { useT } from "@/lib/i18n";
import { ColorsSection, FontsSection, LogosSection } from "./brand-sections";
import { BrandStart } from "./brand-start";
import { PhotosSection } from "./photos-section";
import { useBrand, useBrandPage } from "./use-brand";

type Section = "logos" | "colors" | "fonts" | "photos";

/**
 * Your brand (brand-assets.md): logos, colours, fonts and photos, one thing open at a time.
 * `leftBytes` is the storage the account has left (null: no limit). UI only; see use-brand.
 */
export function BrandPage({
  workspaceId,
  leftBytes,
}: {
  workspaceId: string;
  leftBytes: number | null;
}) {
  const { t } = useT();
  const brand = useBrand(workspaceId);
  const { open, setOpen, byHand, fillByHand } = useBrandPage();

  if (brand.isPending) return <p className="text-muted-foreground">{t("common.loading")}</p>;
  if (brand.isError)
    return (
      <Alert variant="destructive">
        <AlertDescription className="flex flex-wrap items-center gap-3">
          {t("brand.loadFailed")}
          <Button variant="outline" size="sm" onClick={() => brand.refetch()}>
            {t("brand.retry")}
          </Button>
        </AlertDescription>
      </Alert>
    );
  const { data } = brand;
  const { canEdit } = data;
  // An empty kit starts with the logo alone; the rest comes once it is in, or by choice. Once the
  // kit has been shown it stays, also when the person then empties it.
  const empty = data.logos.uploaded === null && data.logos.main === null && data.colors.length === 0;
  if (!empty && !byHand) fillByHand();
  const starting = canEdit && !byHand && empty;

  const card = (section: Section, body: ReactNode, action?: ReactNode) => (
    <section aria-labelledby={`brand-${section}-title`}>
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
          <CardTitle>
            <h2 id={`brand-${section}-title`} className="text-lg font-semibold">
              {t(`brand.${section}.title`)}
            </h2>
          </CardTitle>
          {action}
        </CardHeader>
        <CardContent>{body}</CardContent>
      </Card>
    </section>
  );

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <h1 className="font-display text-2xl font-semibold">{t("brand.title")}</h1>
        <p className="max-w-prose text-muted-foreground">
          {t(canEdit ? "brand.intro" : "brand.intro.member")}
        </p>
      </header>
      {canEdit && <BrandStart workspaceId={workspaceId} leftBytes={leftBytes} brand={data} started={!starting} onByHand={fillByHand} />}
      {!starting && (
        <>
          {card(
            "logos",
            <LogosSection
              workspaceId={workspaceId}
              logos={data.logos}
              canEdit={canEdit}
              leftBytes={leftBytes}
              open={open}
              setOpen={setOpen}
            />,
          )}
          {card(
            "colors",
            <ColorsSection
              workspaceId={workspaceId}
              colors={data.colors}
              canEdit={canEdit}
              hasLogo={data.logos.main !== null}
              open={open}
              setOpen={setOpen}
            />,
          )}
          {card(
            "fonts",
            <FontsSection
              workspaceId={workspaceId}
              fonts={data.fonts}
              choices={data.fontChoices}
              editing={open === "fonts"}
              onDone={() => setOpen(null)}
            />,
            canEdit && open !== "fonts" ? (
              <Button
                variant="outline"
                disabled={open !== null}
                aria-label={t("brand.fonts.edit.label")}
                onClick={() => setOpen("fonts")}
              >
                {t("brand.edit")}
              </Button>
            ) : undefined,
          )}
          {card(
            "photos",
            <PhotosSection
              workspaceId={workspaceId}
              canEdit={canEdit}
              leftBytes={leftBytes}
              open={open}
              setOpen={setOpen}
            />,
          )}
        </>
      )}
    </div>
  );
}
