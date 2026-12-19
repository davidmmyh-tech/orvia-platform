import { Badge } from "@orvistra/ui/ui/badge";
import { Button } from "@orvistra/ui/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@orvistra/ui/ui/dialog";
import { Input } from "@orvistra/ui/ui/input";
import { Label } from "@orvistra/ui/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@orvistra/ui/ui/tabs";
import { ArrowDown, ArrowUp } from "lucide-react";
import { useState } from "react";
import { useT } from "@/lib/i18n";
import { localText } from "../../shared/catalog-rules";
import type { Product, ProductSection, StoreLanguage } from "../../shared/catalog.service";
import { ChangeError, Part } from "../../shared/parts";
import { MAX_SECTIONS, sectionProblem, type SectionValues, sectionValues } from "./product.schema";
import { SectionEditor } from "./section-editor";
import { useSections } from "./use-product";

/** The rules of a document that have a text of their own; any other is said as a document the store cannot take. */
const DOCUMENT_TEXT = { empty: "catalog.sections.problem.empty", too_long: "catalog.problem.document.too_long", too_many_nodes: "catalog.problem.document.too_many_nodes", too_many_pictures: "catalog.problem.document.too_many_pictures", bad_link: "catalog.problem.document.bad_link", bad_table: "catalog.problem.document.bad_table" } as const;

/**
 * A product's formatted sections (what makes it special, its details): a row per section in the
 * order its page shows them, one opened at a time in the editor; saving one sends the whole list.
 * UI only; see useSections.
 */
export function SectionsCard({ workspaceId, product, languages, locked, leftBytes }: { workspaceId: string; product: Product; languages: readonly StoreLanguage[]; locked: boolean; leftBytes: number | null }) {
  const { t, locale } = useT();
  const { open, setOpen, save, move } = useSections(workspaceId, product);
  const { sections } = product;
  const busy = save.isPending || move.isPending;
  return (
    <Part
      id="product-sections"
      title={t("catalog.sections.title")}
      intro={t("catalog.sections.intro", { max: MAX_SECTIONS })}
      action={
        !locked && (
          <Button variant="outline" size="sm" disabled={sections.length >= MAX_SECTIONS || busy} onClick={() => setOpen(sections.length)}>
            {t("catalog.sections.add")}
          </Button>
        )
      }
    >
      {sections.length === 0 ? (
        <p className="text-muted-foreground">{t("catalog.sections.empty")}</p>
      ) : (
        <ul className="divide-y divide-border" aria-busy={busy}>
          {sections.map((section, at) => {
            const name = localText(section.title, locale) || t("catalog.sections.untitled", { n: at + 1 });
            return (
              <li key={section.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <span className="font-medium">{name}</span>
                  {languages.map((language) => section.content[language] !== null && <Badge key={language} variant="off">{t(`catalog.language.${language}`)}</Badge>)}
                </div>
                {!locked && (
                  <div className="flex gap-1">
                    <Button variant="ghost" size="icon-sm" disabled={busy || at === 0} aria-label={t("catalog.moveUp", { name })} onClick={() => move.mutate({ at, by: -1 })}>
                      <ArrowUp aria-hidden />
                    </Button>
                    <Button variant="ghost" size="icon-sm" disabled={busy || at === sections.length - 1} aria-label={t("catalog.moveDown", { name })} onClick={() => move.mutate({ at, by: 1 })}>
                      <ArrowDown aria-hidden />
                    </Button>
                    <Button variant="outline" size="sm" disabled={busy} aria-label={t("catalog.editNamed", { name })} onClick={() => setOpen(at)}>
                      {t("catalog.edit")}
                    </Button>
                    <Button variant="ghost" size="sm" disabled={busy} aria-label={t("catalog.removeNamed", { name })} onClick={() => save.mutate({ at, edited: null })}>
                      {t("catalog.remove")}
                    </Button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <ChangeError error={open === null ? (save.error ?? move.error) : null} />
      <Dialog open={open !== null} onOpenChange={(next) => !next && !busy && setOpen(null)}>
        <DialogContent className="flex max-h-[90dvh] flex-col sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>{t(open !== null && open < sections.length ? "catalog.sections.edit" : "catalog.sections.new")}</DialogTitle>
            <DialogDescription>{t("catalog.sections.dialog")}</DialogDescription>
          </DialogHeader>
          {open !== null && <SectionForm key={open} workspaceId={workspaceId} section={sections[open]} languages={languages} leftBytes={leftBytes} pending={save.isPending} error={save.error} onCancel={() => setOpen(null)} onDone={(edited) => save.mutate({ at: open, edited })} />}
        </DialogContent>
      </Dialog>
    </Part>
  );
}

function SectionForm({
  workspaceId,
  section,
  languages,
  leftBytes,
  pending,
  error,
  onCancel,
  onDone,
}: {
  workspaceId: string;
  section: ProductSection | undefined;
  languages: readonly StoreLanguage[];
  leftBytes: number | null;
  pending: boolean;
  error: unknown;
  onCancel: () => void;
  onDone: (edited: SectionValues) => void;
}) {
  const { t, locale } = useT();
  const [values, setValues] = useState<SectionValues>(() => sectionValues(section));
  const [checked, setChecked] = useState(false);
  // The page's language first where the store has it, so a merchant starts in the one they read.
  const [language, setLanguage] = useState<StoreLanguage>(languages.includes(locale) ? locale : (languages[0] ?? "en"));
  const problem = checked ? sectionProblem(values) : null;
  const problemText = problem === null ? null : problem in DOCUMENT_TEXT ? t(DOCUMENT_TEXT[problem as keyof typeof DOCUMENT_TEXT]) : t("catalog.sections.problem.other");

  const editor = (one: StoreLanguage) => (
    <SectionEditor workspaceId={workspaceId} label={t(`catalog.sections.content.${one}`)} dir={one === "ar" ? "rtl" : "ltr"} value={values.content[one]} leftBytes={leftBytes} onChange={(doc) => setValues((before) => ({ ...before, content: { ...before.content, [one]: doc } }))} />
  );

  return (
    <form
      className="flex min-h-0 flex-col gap-4"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        setChecked(true);
        if (sectionProblem(values) === null) onDone(values);
      }}
    >
      <div className="relative min-h-0 space-y-4 overflow-y-auto pe-1">
        <div className="grid gap-4 sm:grid-cols-2">
          {languages.map((one) => (
            <div key={one} className="space-y-1.5">
              <Label htmlFor={`section-title-${one}`}>{t(`catalog.sections.heading.${one}`)}</Label>
              {/* Mirrors the API's SECTION_TITLE_MAX. */}
              <Input id={`section-title-${one}`} dir={one === "ar" ? "rtl" : "ltr"} maxLength={80} autoComplete="off" value={values.title[one]} onChange={(event) => setValues((before) => ({ ...before, title: { ...before.title, [one]: event.target.value } }))} />
            </div>
          ))}
        </div>
        {languages.length > 1 ? (
          <Tabs value={language} onValueChange={(next) => setLanguage(next as StoreLanguage)}>
            <TabsList>
              {languages.map((one) => (
                <TabsTrigger key={one} value={one}>
                  {t(`catalog.language.${one}`)}
                </TabsTrigger>
              ))}
            </TabsList>
            {languages.map((one) => (
              <TabsContent key={one} value={one}>
                {editor(one)}
              </TabsContent>
            ))}
          </Tabs>
        ) : (
          editor(languages[0] ?? "en")
        )}
      </div>
      {/* One line for what is wrong, whichever side says it: the form before sending, the API after. */}
      {problemText ? (
        <p role="alert" className="min-h-5 text-[13px] font-semibold text-error">
          {problemText}
        </p>
      ) : (
        <ChangeError error={error} />
      )}
      <DialogFooter>
        <Button type="button" variant="outline" disabled={pending} onClick={onCancel}>
          {t("common.cancel")}
        </Button>
        <Button type="submit" loading={pending}>
          {t("catalog.done")}
        </Button>
      </DialogFooter>
    </form>
  );
}
