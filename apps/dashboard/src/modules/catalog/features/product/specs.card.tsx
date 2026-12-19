import { Button } from "@orvistra/ui/ui/button";
import { Input } from "@orvistra/ui/ui/input";
import { Label } from "@orvistra/ui/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@orvistra/ui/ui/select";
import type { ReactNode } from "react";
import { useT } from "@/lib/i18n";
import { localText } from "../../shared/catalog-rules";
import type { Product, Spec, StoreLanguage } from "../../shared/catalog.service";
import { ChangeError, Fact, Part } from "../../shared/parts";
import { useSpecValues } from "./use-product";

/** No choice: a Select's item cannot have an empty value. */
const NONE = "none";

/**
 * What a product states for the store's specs (material, weight): a locked summary until Edit,
 * then one input per spec, saved together. A spec left empty is simply not stated. UI only.
 */
export function SpecsCard({ workspaceId, product, specs, languages, locked, open, onOpen, settingsLink }: { workspaceId: string; product: Product; specs: readonly Spec[]; languages: readonly StoreLanguage[]; locked: boolean; open: boolean; onOpen: (open: boolean) => void; settingsLink?: (label: string) => ReactNode }) {
  const { t, locale } = useT();
  const stated = new Map(product.specs.map((value) => [value.specId, value]));
  const shown = (spec: Spec): string => {
    const value = stated.get(spec.id);
    if (!value) return t("catalog.none");
    if (value.text) return localText(value.text, locale);
    if (value.number !== null) return new Intl.NumberFormat(locale).format(value.number);
    const choice = spec.choices.find((one) => one.id === value.choiceId);
    return choice ? localText(choice.label, locale) : t("catalog.none");
  };
  return (
    <Part
      id="product-specs"
      title={t("catalog.specs.title")}
      intro={t("catalog.specs.intro")}
      action={
        <div className="flex flex-wrap gap-2">
          {settingsLink?.(t("catalog.specs.manage"))}
          {!open && !locked && specs.length > 0 && (
            <Button variant="outline" size="sm" onClick={() => onOpen(true)}>
              {t("catalog.edit")}
            </Button>
          )}
        </div>
      }
    >
      {specs.length === 0 ? (
        <p className="text-muted-foreground">{t("catalog.specs.none")}</p>
      ) : open ? (
        <SpecsForm workspaceId={workspaceId} product={product} specs={specs} languages={languages} onClose={() => onOpen(false)} />
      ) : (
        <dl className="divide-y divide-border">
          {specs.map((spec) => (
            <Fact key={spec.id} label={localText(spec.name, locale)}>
              <bdi>{shown(spec)}</bdi>
            </Fact>
          ))}
        </dl>
      )}
    </Part>
  );
}

function SpecsForm({ workspaceId, product, specs, languages, onClose }: { workspaceId: string; product: Product; specs: readonly Spec[]; languages: readonly StoreLanguage[]; onClose: () => void }) {
  const { t, locale } = useT();
  const { values, set, problems, submit, pending, error } = useSpecValues(workspaceId, product, specs, onClose);
  return (
    <form
      className="space-y-4"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      {specs.map((spec) => {
        const value = values[spec.id];
        if (!value) return null;
        const name = localText(spec.name, locale);
        const id = `product-spec-${spec.id}`;
        const wrong = problems.includes(spec.id);
        return (
          <div key={spec.id} className="space-y-1.5">
            <Label htmlFor={spec.type === "text" ? `${id}-${languages[0] ?? "en"}` : id}>{name}</Label>
            {spec.type === "text" && (
              <div className="flex flex-wrap gap-2">
                {languages.map((language) => (
                  <Input
                    key={language}
                    id={`${id}-${language}`}
                    aria-label={`${name} (${t(`catalog.language.${language}`)})`}
                    aria-invalid={wrong || undefined}
                    placeholder={t(`catalog.language.${language}`)}
                    dir={language === "ar" ? "rtl" : "ltr"}
                    className="w-56"
                    value={value.text[language]}
                    onChange={(event) => set(spec.id, { ...value, text: { ...value.text, [language]: event.target.value } })}
                  />
                ))}
              </div>
            )}
            {spec.type === "number" && <Input id={id} inputMode="decimal" dir="ltr" className="w-40" aria-invalid={wrong || undefined} value={value.number} onChange={(event) => set(spec.id, { ...value, number: event.target.value })} />}
            {spec.type === "choice" && (
              <Select value={value.choiceId || NONE} onValueChange={(chosen) => set(spec.id, { ...value, choiceId: chosen === NONE ? "" : chosen })}>
                <SelectTrigger id={id} className="w-56">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>{t("catalog.specs.notStated")}</SelectItem>
                  {spec.choices.map((choice) => (
                    <SelectItem key={choice.id} value={choice.id}>
                      {localText(choice.label, locale)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            {/* Its line is kept, so a message moves nothing under it. */}
            <p role={wrong ? "alert" : undefined} className="min-h-5 text-[13px] font-semibold text-error">
              {wrong ? t(spec.type === "number" ? "catalog.specs.notANumber" : "validation.tooLong") : ""}
            </p>
          </div>
        );
      })}
      <ChangeError error={error} />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" loading={pending}>
          {t("catalog.done")}
        </Button>
        <Button type="button" variant="outline" disabled={pending} onClick={onClose}>
          {t("common.cancel")}
        </Button>
      </div>
    </form>
  );
}
