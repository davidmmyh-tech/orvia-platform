import { Field, fieldAria } from "@orvistra/ui/app/form-field";
import { RateOutput } from "@/lib/feedback/rate-output";
import { Loader } from "@orvistra/ui/app/loader";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Badge } from "@orvistra/ui/ui/badge";
import { Button } from "@orvistra/ui/ui/button";
import { Checkbox } from "@orvistra/ui/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@orvistra/ui/ui/dialog";
import { Label } from "@orvistra/ui/ui/label";
import { Textarea } from "@orvistra/ui/ui/textarea";
import { type ReactNode, useState } from "react";
import { PictureTile } from "@/lib/files/picture-tile";
import { useT } from "@/lib/i18n";
import { isDraftRunning } from "../../shared/catalog-queries";
import { formatMoney, isWritten, localText } from "../../shared/catalog-rules";
import type { Catalog, DraftGroup, LocalText, ProductDraft, ProductProposal } from "../../shared/catalog.service";
import { ChangeError, Fact } from "../../shared/parts";
import { useDraftReview } from "./use-drafts";

/**
 * A draft the Store manager made, for the person's answer (commerce/store-manager.md): the price
 * and stock first, then what would still be missing, then each part, which can be asked for again
 * with a note. A proposed new category or spec can be left out. Approving changes the catalog and
 * never publishes. UI only; see useDraftReview.
 */
export function ReviewDraftDialog({ workspaceId, draft, catalog, onClose, onApproved }: { workspaceId: string; draft: ProductDraft; catalog: Catalog; onClose: () => void; onApproved: (productId: string, created: boolean) => void }) {
  const { t, locale } = useT();
  const review = useDraftReview(workspaceId, draft, onApproved, onClose);
  const [again, setAgain] = useState<DraftGroup | null>(null);
  const [withoutCategory, setWithoutCategory] = useState(false);
  const [withoutSpecs, setWithoutSpecs] = useState<ReadonlySet<string>>(new Set());
  const { proposal } = draft;
  const running = isDraftRunning(draft);
  const { busy } = review;
  const number = (value: number) => new Intl.NumberFormat(locale).format(value);
  const text = (value: LocalText | null) => (value ? localText(value, locale) : "");

  const section = (group: DraftGroup, children: ReactNode) => {
    const name = t(`catalog.draft.group.${group}`);
    return (
      <section className="space-y-3 border-t border-border pt-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-semibold">{name}</h3>
          <Button type="button" variant="ghost" size="sm" disabled={busy || again !== null} aria-label={t("catalog.draft.review.againNamed", { name })} onClick={() => setAgain(group)}>
            {t("catalog.draft.review.again")}
          </Button>
        </div>
        {children}
        {again === group && (
          <form
            className="space-y-3 rounded-lg border border-border p-3"
            noValidate
            onSubmit={review.note.handleSubmit(({ note }) =>
              review.redo.mutate(
                { group, note },
                {
                  onSuccess: () => {
                    setAgain(null);
                    review.note.reset();
                  },
                },
              ),
            )}
          >
            <Field id="draft-note" label={t("catalog.draft.review.note")} hint={t("catalog.draft.review.note.hint")} error={review.note.formState.errors.note}>
              <Textarea {...fieldAria("draft-note", { hint: t("catalog.draft.review.note.hint"), error: review.note.formState.errors.note })} rows={2} {...review.note.register("note")} />
            </Field>
            <ChangeError error={review.redo.error} />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" size="sm" disabled={review.redo.isPending} onClick={() => setAgain(null)}>
                {t("common.cancel")}
              </Button>
              <Button type="submit" size="sm" loading={review.redo.isPending}>
                {t("catalog.draft.review.again.submit")}
              </Button>
            </div>
          </form>
        )}
      </section>
    );
  };

  return (
    <Dialog open onOpenChange={(next) => !next && !busy && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t("catalog.draft.review.title")}</DialogTitle>
          <DialogDescription>{t("catalog.draft.review.description")}</DialogDescription>
        </DialogHeader>
        {running || !proposal ? (
          <div className="flex min-h-48 items-center justify-center">
            <Loader label={t("catalog.draft.review.working")} />
          </div>
        ) : (
          <div className="space-y-4">
            {draft.error && (
              <Alert variant="destructive">
                <AlertDescription>
                  {t("catalog.draft.review.redoFailed")} {t(`catalog.draft.error.${draft.error}`)}
                </AlertDescription>
              </Alert>
            )}
            <section className="space-y-1">
              <h3 className="font-semibold">{t("catalog.draft.review.numbers")}</h3>
              <p className="text-sm text-muted-foreground">{t(draft.productId ? "catalog.draft.review.numbers.hint.product" : "catalog.draft.review.numbers.hint")}</p>
              <dl className="divide-y divide-border">
                <Fact label={t("catalog.draft.review.price")}>
                  <span className="tabular-nums">{proposal.price === null ? t("catalog.draft.review.noPrice") : formatMoney(proposal.price, catalog.currency, catalog.minorUnits, locale)}</span>
                </Fact>
                <Fact label={t("catalog.draft.review.stock")}>
                  <span className="tabular-nums">{proposal.stock === null ? t("catalog.draft.review.noStock") : number(proposal.stock)}</span>
                </Fact>
              </dl>
            </section>
            {draft.missing.length > 0 && (
              <Alert>
                <AlertDescription>
                  {t("catalog.draft.review.missing")} {new Intl.ListFormat(locale, { type: "conjunction" }).format(draft.missing.map((missing) => t(`catalog.draft.missing.${missing}`)))}.
                </AlertDescription>
              </Alert>
            )}

            {section(
              "texts",
              <dl className="divide-y divide-border">
                {catalog.languages.map((language) => (
                  <Fact key={`title-${language}`} label={t(`catalog.field.title.${language}`)}>
                    <span dir={language === "ar" ? "rtl" : "ltr"}>{proposal.title[language] || t("catalog.none")}</span>
                  </Fact>
                ))}
                {catalog.languages.map((language) => (
                  <div key={`description-${language}`} className="space-y-1 py-3">
                    <dt className="text-sm text-muted-foreground">{t(`catalog.field.description.${language}`)}</dt>
                    <dd dir={language === "ar" ? "rtl" : "ltr"} className="whitespace-pre-line">
                      {proposal.description[language] || t("catalog.none")}
                    </dd>
                  </div>
                ))}
              </dl>,
            )}

            {section(
              "details",
              <Details
                proposal={proposal}
                categoryName={proposal.category?.name ? text(proposal.category.name) : text(review.categories.find((category) => category.id === proposal.category?.id)?.name ?? null)}
                specName={(specId) => text(review.specs.find((spec) => spec.id === specId)?.name ?? null)}
                choiceName={(specId, choiceId) => text(review.specs.find((spec) => spec.id === specId)?.choices.find((choice) => choice.id === choiceId)?.label ?? null)}
                withoutCategory={withoutCategory}
                onCategory={setWithoutCategory}
                withoutSpecs={withoutSpecs}
                onSpec={(key, without) => {
                  const next = new Set(withoutSpecs);
                  if (without) next.add(key);
                  else next.delete(key);
                  setWithoutSpecs(next);
                }}
                disabled={busy}
              />,
            )}

            {section(
              "variants",
              proposal.options.length === 0 ? (
                <p className="text-muted-foreground">{t(draft.productId ? "catalog.draft.review.optionsKept" : "catalog.draft.review.none")}</p>
              ) : (
                <dl className="divide-y divide-border">
                  {proposal.options.map((option, at) => (
                    <Fact key={at} label={text(option.name)}>
                      {new Intl.ListFormat(locale, { type: "unit" }).format(option.values.map((value) => text(value)))}
                    </Fact>
                  ))}
                </dl>
              ),
            )}

            {section(
              "pictures",
              proposal.pictures.length === 0 ? (
                <p className="text-muted-foreground">{t("catalog.draft.review.none")}</p>
              ) : (
                <ul className="flex flex-wrap gap-4">
                  {proposal.pictures.map((picture, at) => (
                    <li key={picture.fileId} className="w-28 space-y-1.5">
                      <PictureTile workspaceId={workspaceId} fileId={picture.fileId} name={t("catalog.pictures.nth", { n: at + 1 })} className="size-28" />
                      <p className="text-[13px] text-muted-foreground">{isWritten(picture.alt) ? text(picture.alt) : t("catalog.none")}</p>
                    </li>
                  ))}
                </ul>
              ),
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
              <p className="text-sm text-muted-foreground tabular-nums">{t("catalog.draft.review.credits", { credits: number(draft.credits) })}</p>
              <RateOutput workspaceId={workspaceId} kind="product_draft" outputId={draft.id} />
            </div>
          </div>
        )}
        <ChangeError error={review.approve.error ?? review.discard.error} />
        <DialogFooter>
          <Button type="button" variant="outline" disabled={running || review.approve.isPending || review.redo.isPending} loading={review.discard.isPending} onClick={() => review.discard.mutate()}>
            {t("catalog.draft.review.discard")}
          </Button>
          <Button type="button" disabled={running || !proposal || review.discard.isPending || review.redo.isPending} loading={review.approve.isPending} onClick={() => review.approve.mutate({ category: withoutCategory, specs: withoutSpecs })}>
            {t(draft.productId ? "catalog.draft.review.approve.product" : "catalog.draft.review.approve")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** The category and the specs of a draft. What the store does not have yet is marked new, with a box to leave it out. */
function Details({
  proposal,
  categoryName,
  specName,
  choiceName,
  withoutCategory,
  onCategory,
  withoutSpecs,
  onSpec,
  disabled,
}: {
  proposal: ProductProposal;
  categoryName: string;
  specName: (specId: string) => string;
  choiceName: (specId: string, choiceId: string) => string;
  withoutCategory: boolean;
  onCategory: (without: boolean) => void;
  withoutSpecs: ReadonlySet<string>;
  onSpec: (key: string, without: boolean) => void;
  disabled: boolean;
}) {
  const { t, locale } = useT();
  const { category, specs } = proposal;
  if (!category && specs.length === 0) return <p className="text-muted-foreground">{t("catalog.draft.review.none")}</p>;
  const create = (id: string, label: string, without: boolean, onChange: (without: boolean) => void) => (
    <span className="flex items-center gap-2">
      <Checkbox id={id} checked={!without} disabled={disabled} onCheckedChange={(checked) => onChange(checked !== true)} />
      <Label htmlFor={id} className="text-sm font-normal">
        {label}
      </Label>
    </span>
  );
  return (
    <dl className="divide-y divide-border">
      {category && (
        <div className="flex flex-wrap items-center justify-between gap-3 py-3">
          <dt className="text-sm text-muted-foreground">{t("catalog.draft.review.category")}</dt>
          <dd className="flex flex-wrap items-center gap-3 font-medium">
            {categoryName || t("catalog.none")}
            {category.name && <Badge variant="info">{t("catalog.draft.review.new")}</Badge>}
            {category.name && create("draft-new-category", t("catalog.draft.review.create", { name: categoryName }), withoutCategory, onCategory)}
          </dd>
        </div>
      )}
      {specs.map((spec, at) => {
        const name = spec.name ? localText(spec.name, locale) : spec.specId ? specName(spec.specId) : "";
        const value = spec.number !== null ? new Intl.NumberFormat(locale).format(spec.number) : spec.choiceId && spec.specId ? choiceName(spec.specId, spec.choiceId) : spec.text ? localText(spec.text, locale) : "";
        return (
          <div key={spec.key ?? spec.specId ?? at} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <dt className="text-sm text-muted-foreground">{name || t("catalog.none")}</dt>
            <dd className="flex flex-wrap items-center gap-3 font-medium">
              {value || t("catalog.none")}
              {spec.key !== null && <Badge variant="info">{t("catalog.draft.review.new")}</Badge>}
              {spec.key !== null && create(`draft-new-spec-${spec.key}`, t("catalog.draft.review.create", { name }), withoutSpecs.has(spec.key), (without) => onSpec(spec.key as string, without))}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
