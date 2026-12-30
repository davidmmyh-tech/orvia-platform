import { Field, fieldAria } from "@orvistra/ui/app/form-field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@orvistra/ui/ui/select";
import { useT } from "@/lib/i18n";
import { PAGE_KINDS, type PageKind } from "./page-kinds";

const AUTO = "auto";

/** Picks what kind of page the Web designer builds (sites/custom-pages.md, The kinds of page), each by its name with a line of what it is, or leaves it (null): to the team for a new page, as it is for one written again. UI only. */
export function PageKindSelect({ id, value, onChange, again = false, disabled = false }: { id: string; value: PageKind | null; onChange: (next: PageKind | null) => void; /** The page is there and is written again. */ again?: boolean; disabled?: boolean }) {
  const { t } = useT();
  const hint = t(again ? "team.pageKind.hint.again" : "team.pageKind.hint");
  return (
    <Field id={id} label={t("team.pageKind.label")} hint={hint}>
      <Select value={value ?? AUTO} disabled={disabled} onValueChange={(next) => onChange(next === AUTO ? null : (next as PageKind))}>
        <SelectTrigger {...fieldAria(id, { hint })} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={AUTO}>{t(again ? "team.pageKind.keep" : "team.pageKind.auto")}</SelectItem>
          {PAGE_KINDS.map((kind) => (
            <SelectItem key={kind} value={kind}>
              {t(`team.pageKind.${kind}`)} <span className="text-muted-foreground">· {t(`team.pageKind.${kind}.about`)}</span>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
}
