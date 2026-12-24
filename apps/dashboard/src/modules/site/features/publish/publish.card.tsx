import { Card, CardContent, CardHeader, CardTitle } from "@orvistra/ui/ui/card";
import { useT } from "@/lib/i18n";
import type { Store } from "../../shared/site.service";
import { PublishDialog } from "./publish.dialog";

/** Where every store's host answers with its sitemap: the stores app's own path (`apps/sites/lib/store-routes.ts`). */
const SITEMAP_PATH = "/sitemap.xml";

/**
 * Whether the store is public, and the way to change it (sites/publishing.md). The owner and
 * admins publish and unpublish; members read. Why a draft cannot be published is said by the
 * page's notice, from the same answer of the API. A suspended store has nothing to do here.
 * UI only; see use-publish.
 */
export function PublishCard({ workspaceId, store }: { workspaceId: string; store: Store }) {
  const { t } = useT();
  if (store.state === "suspended" || !store.host) return null;
  const host = store.ownHost ?? store.host;
  const address = <bdi dir="ltr">{host}</bdi>;

  return (
    <section aria-labelledby="store-publishing-title">
      <Card>
        <CardHeader>
          <CardTitle>
            <h2 id="store-publishing-title" className="text-lg font-semibold">
              {t("site.publishing.title")}
            </h2>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {store.state === "draft" && (
            <div className="space-y-1">
              <p>{t("site.publishing.draft")}</p>
              {store.canEdit && store.publish.allowed && (
                <p className="text-sm text-muted-foreground">
                  {t("site.publishing.ready", { host })}
                </p>
              )}
            </div>
          )}
          {store.state === "published" && (
            <p>
              {t("site.publishing.live")}{" "}
              {store.url ? (
                <a
                  href={store.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium underline underline-offset-4"
                >
                  {address}
                </a>
              ) : (
                <span className="font-medium">{address}</span>
              )}
            </p>
          )}
          {/* A public store's sitemap (sites/seo.md): where the stores app serves it on every store's host. */}
          {store.state === "published" && store.url && (
            <div className="space-y-1 rounded-lg border border-border p-3 text-sm">
              <h3 className="font-semibold">{t("site.publishing.search.title")}</h3>
              <p className="text-muted-foreground">{t("site.publishing.search.body")}</p>
              <p>
                <a
                  href={`${store.url}${SITEMAP_PATH}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium break-all underline underline-offset-4"
                >
                  <bdi dir="ltr">{`${store.url}${SITEMAP_PATH}`}</bdi>
                </a>
              </p>
              <p className="text-muted-foreground">{t("site.publishing.search.note")}</p>
            </div>
          )}
          {store.state === "unavailable" && (
            <div className="space-y-1">
              <p>{t("site.publishing.unavailable")}</p>
              <p className="text-sm text-muted-foreground">
                {t("site.publishing.unavailable.search")}
              </p>
            </div>
          )}
          {store.canEdit ? (
            (store.state !== "draft" || store.publish.allowed) && (
              <PublishDialog
                key={store.state === "draft" ? "publish" : "unpublish"}
                workspaceId={workspaceId}
                action={store.state === "draft" ? "publish" : "unpublish"}
                host={host}
              />
            )
          ) : (
            <p className="text-sm text-muted-foreground">{t("site.publishing.memberOnly")}</p>
          )}
        </CardContent>
      </Card>
    </section>
  );
}
