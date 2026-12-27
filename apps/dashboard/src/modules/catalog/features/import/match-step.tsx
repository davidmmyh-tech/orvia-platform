import { errorKeyOf } from "@orvistra/api-client/form";
import { Loader } from "@orvistra/ui/app/loader";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@orvistra/ui/ui/accordion";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Badge } from "@orvistra/ui/ui/badge";
import { Button } from "@orvistra/ui/ui/button";
import { Input } from "@orvistra/ui/ui/input";
import { Label } from "@orvistra/ui/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@orvistra/ui/ui/select";
import { useState } from "react";
import { useT } from "@/lib/i18n";
import { localText } from "../../shared/catalog-rules";
import type { Spec } from "../../shared/catalog.service";
import { Part } from "../../shared/parts";
import { type FieldId, isFilled, optionOf, takesFallback } from "./import-fields";
import type { Sheet } from "./read-table";
import { useFieldLabel } from "./use-field-label";
import type { Import } from "./use-import";

const NONE = "none";
const HINTED = ["product", "categories", "slug", "compare_price", "cost"] as const;
const hintOf = (field: FieldId) => {
  const known = HINTED.find((each) => each === field);
  return known ? (`catalog.import.field.${known}.hint` as const) : optionOf(field)?.kind === "option" ? ("catalog.import.field.option.hint" as const) : null;
};

/** A second and a third option are asked about once the one before is there: most products have none. */
const offered = (field: FieldId, matchOf: Import["matchOf"]): boolean => {
  const option = optionOf(field);
  return !option || option.n === 1 || isFilled(matchOf(field)) || isFilled(matchOf(`value_${option.n === 2 ? 1 : 2}`));
};

/** Which column fills each field, with an example of what is in it, and what an empty cell takes. UI only. */
export function MatchStep({ flow, sheet, specs }: { flow: Import; sheet: Sheet; specs: readonly Spec[] }) {
  const { t, locale } = useT();
  const { groups, sheets, check } = flow;
  const number = new Intl.NumberFormat(locale);
  const filledIn = (fields: readonly FieldId[]) => fields.filter((field) => isFilled(flow.matchOf(field))).length;
  // The first two are what every file has; the others open by themselves when something in them was recognised.
  const [open, setOpen] = useState(() => groups.filter((group) => group.id === "main" || group.id === "price" || filledIn(group.fields) > 0).map((group) => group.id as string));

  if (check.isPending)
    return (
      <Part id="import-match" title={t("catalog.import.match.title")}>
        <div className="grid min-h-64 place-items-center">
          <Loader label={t("catalog.import.match.checking", { count: number.format(sheet.rows.length) })} />
        </div>
      </Part>
    );

  return (
    <Part id="import-match" title={t("catalog.import.match.title")} intro={t("catalog.import.match.intro", { file: flow.files[0]?.name ?? "", count: number.format(sheet.rows.length) })}>
      {sheets.length > 1 && (
        <div className="max-w-xs space-y-1.5">
          <Label htmlFor="import-sheet">{t("catalog.import.sheet")}</Label>
          <Select value={String(flow.sheetAt)} onValueChange={(value) => flow.setSheet(Number(value))}>
            <SelectTrigger id="import-sheet" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {sheets.map((each, at) => (
                <SelectItem key={each.name} value={String(at)}>
                  {each.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}

      <Accordion type="multiple" value={open} onValueChange={setOpen}>
        {groups.map((group) => {
          const count = filledIn(group.fields);
          return (
            <AccordionItem key={group.id} value={group.id}>
              <AccordionTrigger>
                <span className="flex flex-1 flex-wrap items-center gap-2 text-[15px] font-semibold">
                  {t(`catalog.import.group.${group.id}`)}
                  {count > 0 && <Badge variant="info">{t("catalog.import.match.matched", { count })}</Badge>}
                </span>
              </AccordionTrigger>
              <AccordionContent className="space-y-1">
                {group.id === "options" && <p className="max-w-prose pb-2 text-[13px] text-muted-foreground">{t("catalog.import.group.options.hint")}</p>}
                <ul className="divide-y divide-border">
                  {group.fields.filter((field) => offered(field, flow.matchOf)).map((field) => (
                    <FieldRow key={field} field={field} flow={flow} sheet={sheet} specs={specs} />
                  ))}
                </ul>
              </AccordionContent>
            </AccordionItem>
          );
        })}
      </Accordion>

      {check.isError && (
        <Alert variant="destructive">
          <AlertDescription>
            {t("catalog.import.match.checkFailed")} {t(errorKeyOf(check.error))}
          </AlertDescription>
        </Alert>
      )}
      <div className="flex flex-wrap items-center justify-end gap-3">
        <p className={flow.canCheck ? "invisible me-auto text-sm" : "me-auto text-sm text-muted-foreground"}>{t("catalog.import.match.needTitle")}</p>
        <Button variant="outline" onClick={flow.back}>
          {t("catalog.import.back")}
        </Button>
        <Button disabled={!flow.canCheck} onClick={() => check.mutate()}>
          {t("catalog.import.match.submit")}
        </Button>
      </div>
    </Part>
  );
}

function FieldRow({ field, flow, sheet, specs }: { field: FieldId; flow: Import; sheet: Sheet; specs: readonly Spec[] }) {
  const { t, locale } = useT();
  const label = useFieldLabel(specs)(field);
  const match = flow.matchOf(field);
  const hint = hintOf(field);
  const choices = specs.find((spec) => `spec:${spec.id}` === field && spec.type === "choice")?.choices;
  const id = `import-${field}`;

  return (
    <li className="grid items-center gap-x-4 gap-y-2 py-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_minmax(0,1fr)]">
      <div>
        <p className="text-sm font-medium">{label}</p>
        {hint && <p className="text-[13px] text-muted-foreground">{t(hint)}</p>}
      </div>
      <Select value={match.column === null ? NONE : String(match.column)} onValueChange={(value) => flow.setColumn(field, value === NONE ? null : Number(value))}>
        <SelectTrigger aria-label={t("catalog.import.match.columnFor", { field: label })} className="w-full min-w-0 *:data-[slot=select-value]:min-w-0">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={NONE}>
            <span className="text-muted-foreground">{t("catalog.import.match.none")}</span>
          </SelectItem>
          {sheet.columns.map((column, at) => (
            <SelectItem key={at} value={String(at)}>
              <span className="flex min-w-0 items-baseline gap-2">
                <bdi className="shrink-0">{column.name || t("catalog.import.match.unnamed", { number: at + 1 })}</bdi>
                {column.sample && <bdi className="max-w-40 truncate text-[13px] text-muted-foreground">{column.sample}</bdi>}
              </span>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {!takesFallback(field) ? null : choices ? (
        <Select value={match.fallback || NONE} onValueChange={(value) => flow.setFallback(field, value === NONE ? "" : value)}>
          <SelectTrigger id={id} aria-label={t("catalog.import.match.defaultFor", { field: label })} className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={NONE}>{t("catalog.import.match.noDefault")}</SelectItem>
            {choices.map((choice) => (
              <SelectItem key={choice.id} value={choice.label.en || choice.label.ar}>
                {localText(choice.label, locale)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : (
        <Input id={id} dir="auto" aria-label={t("catalog.import.match.defaultFor", { field: label })} placeholder={t("catalog.import.match.default")} maxLength={2000} value={match.fallback} onChange={(event) => flow.setFallback(field, event.target.value)} />
      )}
    </li>
  );
}
