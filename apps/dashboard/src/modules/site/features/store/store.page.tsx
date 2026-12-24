import { errorKeyOf } from "@orvistra/api-client/form";
import { PageLoader } from "@orvistra/ui/app/loader";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Badge } from "@orvistra/ui/ui/badge";
import { Button } from "@orvistra/ui/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@orvistra/ui/ui/card";
import { type ReactNode, useState } from "react";
import { useT } from "@/lib/i18n";
import type { PublishRefusal, Store, StoreLanguage, StoreState } from "../../shared/site.service";
import { StoreForm } from "./store-form";
import { useStore } from "./use-store";

const STATE_TONE = {
  draft: "off",
  published: "ok",
  unavailable: "warn",
  suspended: "bad",
} as const satisfies Record<StoreState, string>;
/** A store language's name in the page's language (the shared `common.*` names are each in its own, for the switch). */
const LANGUAGE_NAME = { en: "site.language.en", ar: "site.language.ar" } as const satisfies Record<
  StoreLanguage,
  string
>;
/** The refusals billing can lift: they get the link there. */
const BILLING_LIFTS: readonly PublishRefusal[] = [
  "plan_required",
  "website_not_paid",
  "workspace_locked",
];

/**
 * A workspace's website (sites/store.md): the store's address and languages, its state,
 * and what stands between it and being public. `billingLink` is the way to billing, for those who
 * can open it; `preview`, `domain` and `publishing` are cards of their own, each its own
 * feature, shown once the store is set up.
 * UI only; see use-store.
 */
export function StorePage({
  workspaceId,
  billingLink,
  preview,
  domain,
  publishing,
  editorLink,
  templatesLink,
  pagesLink,
  designLink,
}: {
  /** The way to the site's editor, shown once the store is set up. */
  editorLink?: (label: string) => ReactNode;
  /** The way to choosing the store's template, shown once the store is set up. */
  templatesLink?: (label: string) => ReactNode;
  /** The way to the store's custom pages; absent while they are closed. */
  pagesLink?: (label: string) => ReactNode;
  /** The way to asking for a custom design; only for the account's owner and admins. */
  designLink?: (label: string) => ReactNode;
  workspaceId: string;
  billingLink?: (label: string) => ReactNode;
  preview?: (canReset: boolean) => ReactNode;
  domain?: (canEdit: boolean) => ReactNode;
  publishing?: (store: Store) => ReactNode;
}) {
  const { t, locale } = useT();
  const store = useStore(workspaceId);
  const [editing, setEditing] = useState(false);

  if (store.isPending) return <PageLoader label={t("site.loading")} />;
  if (store.isError)
    return (
      <Alert variant="destructive">
        <AlertDescription className="flex flex-wrap items-center gap-3">
          <span>
            {t("site.loadFailed")} {t(errorKeyOf(store.error))}
          </span>
          <Button variant="outline" size="sm" onClick={() => store.refetch()}>
            {t("common.retry")}
          </Button>
        </AlertDescription>
      </Alert>
    );
  const { data } = store;
  const { refusal } = data.publish;
  const notice =
    refusal === null
      ? "site.publish.allowed"
      : refusal === "store_not_set_up" && !data.canEdit
        ? "site.publish.store_not_set_up.member"
        : (`site.publish.${refusal}` as const);
  const formOpen = data.canEdit && (!data.setUp || editing);

  return (
    <div className="max-w-2xl space-y-6">
      <header className="space-y-2">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="font-display text-2xl font-semibold">{t("site.title")}</h1>
          <Badge
            variant={STATE_TONE[data.state]}
            aria-label={`${t("site.state.label")}: ${t(`site.state.${data.state}`)}`}
          >
            {t(`site.state.${data.state}`)}
          </Badge>
        </div>
        <p className="max-w-prose text-muted-foreground">
          {t(data.canEdit ? "site.intro" : "site.intro.member")}
        </p>
      </header>

      {/* A store that is public has nothing in its way to say. */}
      {data.state !== "published" && (
        <Alert variant={data.state === "suspended" ? "destructive" : "default"}>
          <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
            <span>{t(notice)}</span>
            {refusal && BILLING_LIFTS.includes(refusal) && billingLink?.(t("site.publish.billing"))}
            {refusal === "policies_missing" &&
              data.canEdit &&
              editorLink?.(t("site.publish.writePolicies"))}
          </AlertDescription>
        </Alert>
      )}

      {data.setUp && editorLink && (
        <section aria-labelledby="store-site-title">
          <Card>
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
              <CardTitle>
                <h2 id="store-site-title" className="text-lg font-semibold">
                  {t("site.editor.card.title")}
                </h2>
              </CardTitle>
              {editorLink(t("site.editor.open"))}
            </CardHeader>
            <CardContent>
              <p className="text-muted-foreground">{t("site.editor.card.intro")}</p>
            </CardContent>
          </Card>
        </section>
      )}
      {data.setUp && templatesLink && (
        <section aria-labelledby="store-template-title">
          <Card>
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
              <CardTitle>
                <h2 id="store-template-title" className="text-lg font-semibold">
                  {t("template.title")}
                </h2>
              </CardTitle>
              {templatesLink(t("template.card.open"))}
            </CardHeader>
            <CardContent>
              <p className="text-muted-foreground">{t("template.card.intro")}</p>
            </CardContent>
          </Card>
        </section>
      )}
      {data.setUp && pagesLink && (
        <section aria-labelledby="store-pages-title">
          <Card>
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
              <CardTitle>
                <h2 id="store-pages-title" className="text-lg font-semibold">
                  {t("pages.title")}
                </h2>
              </CardTitle>
              {pagesLink(t("pages.card.open"))}
            </CardHeader>
            <CardContent>
              <p className="text-muted-foreground">{t("pages.card.intro")}</p>
            </CardContent>
          </Card>
        </section>
      )}
      {data.setUp && designLink && (
        <section aria-labelledby="store-design-title">
          <Card>
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
              <CardTitle>
                <h2 id="store-design-title" className="text-lg font-semibold">
                  {t("design.title")}
                </h2>
              </CardTitle>
              {designLink(t("design.card.open"))}
            </CardHeader>
            <CardContent>
              <p className="text-muted-foreground">{t("design.card.intro")}</p>
            </CardContent>
          </Card>
        </section>
      )}
      {data.setUp && publishing?.(data)}
      {/* A suspended store's preview link does not work (the API refuses it), so it is not offered. */}
      {data.setUp && data.state !== "suspended" && preview?.(data.canEdit)}
      {data.setUp && data.state !== "suspended" && domain?.(data.canEdit)}

      {(data.setUp || data.canEdit) && (
        <section aria-labelledby="store-facts-title">
          <Card>
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
              <CardTitle>
                <h2 id="store-facts-title" className="text-lg font-semibold">
                  {t("site.facts.title")}
                </h2>
              </CardTitle>
              {data.setUp && data.canEdit && !editing && (
                <Button variant="outline" size="sm" onClick={() => setEditing(true)}>
                  {t("site.facts.edit")}
                </Button>
              )}
            </CardHeader>
            <CardContent>
              {formOpen ? (
                <StoreForm
                  workspaceId={workspaceId}
                  store={data}
                  onClose={data.setUp ? () => setEditing(false) : undefined}
                />
              ) : (
                <StoreFacts store={data} locale={locale} />
              )}
            </CardContent>
          </Card>
        </section>
      )}
    </div>
  );
}

/** The store's facts, read only. */
function StoreFacts({ store, locale }: { store: Store; locale: string }) {
  const { t } = useT();
  const languages = new Intl.ListFormat(locale, { type: "conjunction" }).format(
    store.languages.map((language) => t(LANGUAGE_NAME[language])),
  );
  const row = (label: string, value: ReactNode) => (
    <div className="flex flex-wrap items-baseline justify-between gap-3 py-3">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="font-medium">{value}</dd>
    </div>
  );
  return (
    <dl className="divide-y divide-border">
      {row(t("site.facts.address"), <bdi dir="ltr">{store.host ?? store.slug}</bdi>)}
      {row(t("site.facts.languages"), languages)}
      {store.defaultLanguage &&
        row(t("site.facts.defaultLanguage"), t(LANGUAGE_NAME[store.defaultLanguage]))}
    </dl>
  );
}
