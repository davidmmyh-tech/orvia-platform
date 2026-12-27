import { ApiError } from "@orvistra/api-client";
import { errorKeyOf } from "@orvistra/api-client/form";
import { PageLoader } from "@orvistra/ui/app/loader";
import { Alert, AlertDescription, AlertTitle } from "@orvistra/ui/ui/alert";
import { Badge } from "@orvistra/ui/ui/badge";
import { Button } from "@orvistra/ui/ui/button";
import { Eye, Sparkles } from "lucide-react";
import { type ReactNode, useState } from "react";
import { useT } from "@/lib/i18n";
import { ChooseTemplateDialog } from "./choose-template.dialog";
import { TemplatePreviewDialog } from "./template-preview.dialog";
import { THUMBNAILS } from "./thumbnails";
import type { TemplateKey } from "../../shared/site.service";
import { useFillCost } from "../../shared/use-fill-cost";
import {
  type OfferedTemplate,
  offeredTemplates,
  useAdaptTexts,
  useTemplates,
} from "./use-templates";

/**
 * The store's templates (sites/templates.md, "Changing template"): each one as its sample store
 * looks, its name and the products it is made for; "View" opens the store itself drawn in it, in
 * a dialog. UI only; see
 * use-templates.
 */
export function TemplatesPage({
  workspaceId,
  back,
  editor,
}: {
  workspaceId: string;
  back: (label: string) => ReactNode;
  editor: (label: string) => ReactNode;
}) {
  const { t } = useT();
  const { offer, link } = useTemplates(workspaceId);

  if (offer.isPending) return <PageLoader label={t("template.loading")} />;
  if (offer.isError) {
    const notSetUp =
      offer.error instanceof ApiError && offer.error.errorCode === "store_not_set_up";
    return (
      <Alert variant={notSetUp ? "default" : "destructive"}>
        <AlertDescription className="flex flex-wrap items-center gap-3">
          <span>
            {notSetUp
              ? t("template.notSetUp")
              : `${t("template.loadFailed")} ${t(errorKeyOf(offer.error))}`}
          </span>
          {notSetUp ? (
            back(t("template.back"))
          ) : (
            <Button variant="outline" size="sm" onClick={() => void offer.refetch()}>
              {t("common.retry")}
            </Button>
          )}
        </AlertDescription>
      </Alert>
    );
  }
  const offered = offeredTemplates(offer.data);
  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <div className="-ms-3">{back(t("template.back"))}</div>
        <h1 className="font-display text-2xl font-semibold">{t("template.title")}</h1>
        <p className="max-w-prose text-muted-foreground">
          {t(offer.data.canEdit ? "template.intro" : "template.intro.member")}
        </p>
      </header>
      {offered ? (
        <Chooser
          editor={editor}
          workspaceId={workspaceId}
          offered={offered}
          current={offer.data.current}
          isPublic={offer.data.public}
          canEdit={offer.data.canEdit}
          link={link}
        />
      ) : (
        <Alert>
          <AlertDescription className="flex flex-wrap items-center gap-3">
            <span>{t("template.reload")}</span>
            <Button variant="outline" size="sm" onClick={() => window.location.reload()}>
              {t("template.reload.action")}
            </Button>
          </AlertDescription>
        </Alert>
      )}
    </div>
  );
}

function Chooser({
  editor,
  workspaceId,
  offered,
  current,
  isPublic,
  canEdit,
  link,
}: {
  editor: (label: string) => ReactNode;
  workspaceId: string;
  offered: OfferedTemplate[];
  current: string;
  isPublic: boolean;
  canEdit: boolean;
  link: ReturnType<typeof useTemplates>["link"];
}) {
  const { t, locale } = useT();
  const [viewing, setViewing] = useState<OfferedTemplate | null>(null);
  // The template the store left, once it changed here: what the Web designer may adapt from.
  const [left, setLeft] = useState<TemplateKey | null>(null);
  const inUse = offered.find((item) => item.key === current);
  // Only once the page knows the new one: until then the two are the same.
  const changed = left !== null && left !== current;

  return (
    <div className="space-y-6">
      <ul aria-label={t("template.list")} className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
        {offered.map((item) => {
          const name = item.name[locale];
          const view = () => setViewing(item);
          return (
            <li
              key={item.key}
              aria-label={name}
              className="flex flex-col overflow-hidden rounded-2xl border border-border bg-card"
            >
              {/* The picture opens the same view as the button: one stop for the keyboard and for a screen reader. */}
              <button
                type="button"
                tabIndex={-1}
                aria-hidden
                onClick={view}
                className="block border-b border-border bg-subtle px-5 pt-5 transition hover:bg-muted"
              >
                <img
                  src={THUMBNAILS[item.key][locale]}
                  alt=""
                  width={640}
                  height={400}
                  loading="lazy"
                  className="block aspect-[16/10] w-full rounded-t-xl border border-b-0 border-border bg-white object-cover object-top"
                />
              </button>
              <div className="flex flex-1 flex-col gap-2 p-5">
                <div className="flex min-h-7 flex-wrap items-center justify-between gap-2">
                  <h2 className="text-lg font-semibold">{name}</h2>
                  {item.key === current && <Badge variant="ok">{t("template.current")}</Badge>}
                </div>
                <p className="text-sm text-muted-foreground">{item.summary[locale]}</p>
                <p className="sr-only">{t("template.productTypes")}</p>
                <ul className="flex flex-wrap gap-1.5 pt-1">
                  {item.productTypes.map((type) => (
                    <li key={type.en}>
                      <Badge variant="off">{type[locale]}</Badge>
                    </li>
                  ))}
                </ul>
                <div className="mt-auto flex flex-wrap gap-2 pt-4">
                  <Button
                    variant="outline"
                    onClick={view}
                    aria-label={t("template.view.label", { name })}
                  >
                    <Eye aria-hidden />
                    {t("template.view")}
                  </Button>
                  {item.key !== current && canEdit && (
                    <ChooseTemplateDialog
                      workspaceId={workspaceId}
                      templateKey={item.key}
                      name={name}
                      isPublic={isPublic}
                      current={current as TemplateKey}
                      onDone={setLeft}
                    />
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
      <div role="status">
        {changed && inUse && left && (
          <Adapt
            key={`${left} ${inUse.key}`}
            workspaceId={workspaceId}
            to={inUse}
            from={left}
            fromName={offered.find((item) => item.key === left)?.name[locale] ?? left}
            hasWords={offered.find((item) => item.key === left)?.saved ?? false}
            canEdit={canEdit}
            editor={editor}
          />
        )}
      </div>
      <p className="max-w-prose text-sm text-muted-foreground">{t("template.kept")}</p>
      {viewing && (
        <TemplatePreviewDialog
          key={viewing.key}
          workspaceId={workspaceId}
          offered={offered}
          viewing={viewing}
          current={current}
          isPublic={isPublic}
          canEdit={canEdit}
          link={link}
          onClose={() => setViewing(null)}
          onChanged={(from) => {
            setViewing(null);
            setLeft(from);
          }}
        />
      )}
    </div>
  );
}

/** Said once the template changed: the change is done, and the Web designer can adapt the texts to it. UI only; see useAdaptTexts. */
function Adapt({
  workspaceId,
  to,
  from,
  fromName,
  hasWords,
  canEdit,
  editor,
}: {
  workspaceId: string;
  to: OfferedTemplate;
  from: TemplateKey;
  fromName: string;
  /** Whether the store saved anything in the template it left: with nothing there, there is nothing to adapt. */
  hasWords: boolean;
  canEdit: boolean;
  editor: (label: string) => ReactNode;
}) {
  const { t, locale } = useT();
  const { adapt, pending, started, error } = useAdaptTexts(workspaceId);
  const name = to.name[locale];
  return (
    <Alert variant="success">
      <AlertTitle>{t("template.done", { name })}</AlertTitle>
      <AlertDescription className="space-y-3">
        {started ? (
          <>
            <p>{t("template.adapt.started")}</p>
            {editor(t("template.adapt.editor"))}
          </>
        ) : canEdit && !hasWords ? (
          <>
            <p>{t("template.adapt.nothing", { from: fromName })}</p>
            {editor(t("template.adapt.editor"))}
          </>
        ) : (
          canEdit && (
            <>
              <p>{t("template.adapt.text", { name, from: fromName })}</p>
              <AdaptCost workspaceId={workspaceId} />
              {error != null && (
                <p className="font-semibold text-error">
                  {t("template.adapt.failed")} {t(errorKeyOf(error))}
                </p>
              )}
              <Button loading={pending} onClick={() => adapt(to, from)}>
                <Sparkles aria-hidden />
                {t("template.adapt.action")}
              </Button>
            </>
          )
        )}
      </AlertDescription>
    </Alert>
  );
}

/** What adapting the texts may take. It makes no picture and no film, so the texts' part is all of it. */
function AdaptCost({ workspaceId }: { workspaceId: string }) {
  const { t } = useT();
  const { cost, loading } = useFillCost(workspaceId, null);
  return (
    <p>
      {loading
        ? t("site.fill.cost.loading")
        : cost?.texts != null
          ? t("template.adapt.cost", { credits: cost.texts })
          : t("template.adapt.costUnknown")}
    </p>
  );
}
