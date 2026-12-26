import { PageLoader } from "@orvistra/ui/app/loader";
import { Alert, AlertDescription, AlertTitle } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import type { ReactNode } from "react";
import { useT } from "@/lib/i18n";
import type { BriefSection, SavedSection } from "../../shared/brief.service";
import { BusinessDetailsSection } from "./business-details.section";
import { BriefStart } from "./brief-start";
import { requiredDone } from "./brief.schema";
import { ProductsSection } from "./products-section";
import { SectionCard } from "./section-card";
import {
  AudienceForm,
  BusinessForm,
  ChannelsForm,
  GoalsForm,
  RulesForm,
  VoiceForm,
} from "./section-forms";
import {
  AudienceSummary,
  BusinessSummary,
  ChannelsSummary,
  Empty,
  GoalsSummary,
  RulesSummary,
  VoiceSummary,
} from "./section-summaries";
import { useBrief, usePrepare } from "./use-brief";

/**
 * Prepare your workspace (workspace-brief.md): the brief, a section at a time. Each section is a
 * locked summary until Edit; one part is open at a time. Members read it. UI only; see use-brief.
 */
export function PreparePage({ workspaceId }: { workspaceId: string }) {
  const { t } = useT();
  const brief = useBrief(workspaceId);
  const { open, setOpen, draft, setDraft, checked, dropDraftProduct, byHand, fillByHand } = usePrepare();

  if (brief.isPending) return <PageLoader />;
  if (brief.isError) {
    return (
      <Alert variant="destructive">
        <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
          {t("brief.loadFailed")}
          <Button variant="outline" size="sm" onClick={() => void brief.refetch()}>
            {t("brief.retry")}
          </Button>
        </AlertDescription>
      </Alert>
    );
  }

  const { data } = brief;
  const { canEdit } = data;
  const progress = requiredDone(data.done);
  const close = () => setOpen(null);
  const draftLeft =
    draft !== null &&
    (draft.products.length > 0 ||
      [draft.business, draft.audience, draft.voice, draft.goals, draft.rules].some(Boolean));

  // An empty brief starts with one box; the sections come once it is filled, or by choice. Once
  // the sections have been shown they stay, also when the person then empties them.
  const started = Object.values(data.done).some(Boolean);
  if (started && !byHand) fillByHand();
  const starting = canEdit && data.draft === "open" && !byHand && draft === null && !started;

  /** The button that opens a section: nothing else may be open. */
  const edit = (section: SavedSection, hasDraft: boolean) =>
    canEdit && open !== section ? (
      <Button
        variant={hasDraft ? "default" : "outline"}
        disabled={open !== null}
        aria-label={hasDraft ? undefined : t("brief.edit.label", { section: t(`brief.section.${section}`) })}
        onClick={() => setOpen(section)}
      >
        {t(hasDraft ? "brief.check" : "brief.edit")}
      </Button>
    ) : undefined;

  const card = (section: BriefSection, hasDraft: boolean, body: ReactNode) => (
    <SectionCard
      key={section}
      section={section}
      done={data.done[section]}
      draft={hasDraft}
      action={section === "products" ? undefined : edit(section, hasDraft)}
    >
      {body}
    </SectionCard>
  );

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <h1 className="font-display text-2xl font-semibold">{t("brief.title")}</h1>
        <p className="max-w-prose text-muted-foreground">
          {t(canEdit ? "brief.intro" : "brief.intro.member")}
        </p>
        <p className="text-[13px] font-semibold" role="status">
          {t("brief.progress", progress)}
        </p>
      </header>

      <Alert variant={data.ready ? "success" : "default"}>
        <AlertTitle>{t(data.ready ? "brief.ready.title" : "brief.notReady.title")}</AlertTitle>
        <AlertDescription>{t(data.ready ? "brief.ready.body" : "brief.notReady.body")}</AlertDescription>
      </Alert>

      {canEdit && data.draft === "open" && (
        <BriefStart workspaceId={workspaceId} started={!starting} disabled={open !== null} onDraft={setDraft} onByHand={fillByHand} />
      )}
      {canEdit && data.draft !== "open" && (
        <Alert>
          <AlertDescription>{t("brief.shortcut.unavailable")}</AlertDescription>
        </Alert>
      )}

      {canEdit && draft && (draftLeft || draft.filled.length > 0) && (
        <Alert variant={draftLeft ? "warning" : "success"}>
          <AlertTitle>{t(draft.filled.length === 0 ? "brief.shortcut.result.title" : draftLeft ? "brief.fill.partly.title" : "brief.fill.done.title")}</AlertTitle>
          <AlertDescription className="space-y-3">
            <p>{t(draft.filled.length === 0 ? "brief.shortcut.result.body" : draftLeft ? "brief.fill.partly.body" : "brief.fill.done.body", { credits: draft.credits })}</p>
            <Button variant="outline" size="sm" disabled={open !== null} onClick={() => setDraft(null)}>
              {t(draftLeft ? "brief.shortcut.discard" : "brief.fill.ok")}
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {!starting && (
        <>
      {card(
        "business",
        Boolean(draft?.business),
        open === "business" ? (
          <BusinessForm
            workspaceId={workspaceId}
            saved={data.business}
            brandName={data.brandName}
            draft={draft?.business}
            onSaved={() => {
              checked("business");
              close();
            }}
            onCancel={close}
          />
        ) : data.business ? (
          <BusinessSummary value={data.business} brandName={data.brandName} />
        ) : (
          <Empty />
        ),
      )}

      {card(
        "products",
        Boolean(draft?.products.length),
        <ProductsSection
          workspaceId={workspaceId}
          products={data.products}
          drafts={draft?.products ?? []}
          canEdit={canEdit}
          open={open}
          setOpen={setOpen}
          onDraftDone={dropDraftProduct}
        />,
      )}

      {card(
        "audience",
        Boolean(draft?.audience),
        open === "audience" ? (
          <AudienceForm
            workspaceId={workspaceId}
            saved={data.audience}
            draft={draft?.audience}
            onSaved={() => {
              checked("audience");
              close();
            }}
            onCancel={close}
          />
        ) : data.audience ? (
          <AudienceSummary value={data.audience} />
        ) : (
          <Empty />
        ),
      )}

      {card(
        "voice",
        Boolean(draft?.voice),
        open === "voice" ? (
          <VoiceForm
            workspaceId={workspaceId}
            saved={data.voice}
            draft={draft?.voice}
            onSaved={() => {
              checked("voice");
              close();
            }}
            onCancel={close}
          />
        ) : data.voice ? (
          <VoiceSummary value={data.voice} />
        ) : (
          <Empty />
        ),
      )}

      {card(
        "goals",
        Boolean(draft?.goals),
        open === "goals" ? (
          <GoalsForm
            workspaceId={workspaceId}
            saved={data.goals}
            draft={draft?.goals}
            onSaved={() => {
              checked("goals");
              close();
            }}
            onCancel={close}
          />
        ) : data.goals ? (
          <GoalsSummary value={data.goals} />
        ) : (
          <Empty />
        ),
      )}

      {card(
        "channels",
        false,
        open === "channels" ? (
          <ChannelsForm workspaceId={workspaceId} saved={data.channels} onSaved={close} onCancel={close} />
        ) : data.channels ? (
          <ChannelsSummary value={data.channels} />
        ) : (
          <Empty />
        ),
      )}

      {card(
        "rules",
        Boolean(draft?.rules),
        open === "rules" ? (
          <RulesForm
            workspaceId={workspaceId}
            saved={data.rules}
            draft={draft?.rules}
            onSaved={() => {
              checked("rules");
              close();
            }}
            onCancel={close}
          />
        ) : data.rules ? (
          <RulesSummary value={data.rules} />
        ) : (
          <Empty />
        ),
      )}
        </>
      )}

      <BusinessDetailsSection workspaceId={workspaceId} open={open} setOpen={setOpen} />
    </div>
  );
}
