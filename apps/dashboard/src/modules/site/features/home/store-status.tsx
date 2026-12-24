import { errorKeyOf } from "@orvistra/api-client/form";
import { Loader } from "@orvistra/ui/app/loader";
import { Badge } from "@orvistra/ui/ui/badge";
import { Button } from "@orvistra/ui/ui/button";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ExternalLink } from "lucide-react";
import { useT } from "@/lib/i18n";
import { storeQuery } from "../../shared/site-queries";
import type { Store } from "../../shared/site.service";

const TONE: Record<Store["state"], "off" | "ok" | "warn" | "bad"> = {
  draft: "off",
  published: "ok",
  unavailable: "warn",
  suspended: "bad",
};

/**
 * On a workspace's home (workspace-home.md): whether the store is live, as the API works it out,
 * with the way to its website page, and to the store itself once it is public. One line. UI only.
 */
export function StoreStatus({ workspaceId }: { workspaceId: string }) {
  const { t } = useT();
  const store = useQuery(storeQuery(workspaceId));

  if (store.isPending)
    return <Loader inline label={t("home.storeStatus.loading")} className="min-h-9" />;
  if (store.isError)
    return (
      <p className="flex min-h-9 flex-wrap items-center gap-2 text-sm text-error">
        {t("home.storeStatus.failed")} {t(errorKeyOf(store.error))}
        <Button variant="outline" size="sm" onClick={() => void store.refetch()}>
          {t("common.retry")}
        </Button>
      </p>
    );

  const { state, setUp, url } = store.data;
  return (
    <div className="flex min-h-9 flex-wrap items-center gap-3">
      {setUp && <Badge variant={TONE[state]}>{t(`site.state.${state}`)}</Badge>}
      <span className="text-sm">
        {t(setUp ? `home.storeStatus.${state}` : "home.storeStatus.notSetUp")}
      </span>
      {state === "published" && url ? (
        <Button asChild variant="outline" size="sm">
          <a href={url} target="_blank" rel="noreferrer">
            {t("home.storeStatus.visit")}
            <ExternalLink aria-hidden />
          </a>
        </Button>
      ) : (
        <Button asChild variant="outline" size="sm">
          <Link to="/w/$workspaceId/website" params={{ workspaceId }}>
            {t("home.storeStatus.open")}
          </Link>
        </Button>
      )}
    </div>
  );
}
