import { isContentKey } from "@orvia/content/schemas";
import { Button } from "@orvia/ui/ui/button";
import { createRoute, Link, notFound } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { useT } from "@/lib/i18n";
import { signedInRoute } from "@/root-route";
import { EditEntryPage } from "./features/edit-entry/edit-entry.page";
import { EntryListPage } from "./features/entry-list/entry-list.page";
import { LandingDeploysPanel } from "./features/landing-deploys/landing-deploys.panel";
import { VersionHistoryPanel } from "./features/version-history/version-history.panel";

function EntryListRoute() {
  const { t } = useT();
  return (
    <EntryListPage
      editLink={(entry) => (
        <Button asChild variant="outline" size="sm">
          <Link to="/cms/$entryKey" params={{ entryKey: entry.key }}>
            {t("cms.edit")}
          </Link>
        </Button>
      )}
      footer={<LandingDeploysPanel />}
    />
  );
}

const entryListRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/cms",
  component: EntryListRoute,
});

function EditEntryRoute() {
  const { t } = useT();
  const { entryKey } = editEntryRoute.useLoaderData();
  return (
    <EditEntryPage
      entryKey={entryKey}
      back={
        <Link to="/cms" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4 rtl:rotate-180" />
          {t("cms.back")}
        </Link>
      }
      aside={<VersionHistoryPanel entryKey={entryKey} />}
    />
  );
}

const editEntryRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/cms/$entryKey",
  loader: ({ params }) => {
    if (!isContentKey(params.entryKey)) throw notFound();
    return { entryKey: params.entryKey };
  },
  component: EditEntryRoute,
});

export const cmsRoutes = [entryListRoute, editEntryRoute] as const;
