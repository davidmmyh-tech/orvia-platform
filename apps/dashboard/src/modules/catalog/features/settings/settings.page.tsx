import { Field, fieldAria, FormError, TextField } from "@orvistra/ui/app/form-field";
import { PageLoader } from "@orvistra/ui/app/loader";
import { Badge } from "@orvistra/ui/ui/badge";
import { Button } from "@orvistra/ui/ui/button";
import { Checkbox } from "@orvistra/ui/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@orvistra/ui/ui/dialog";
import { Input } from "@orvistra/ui/ui/input";
import { Label } from "@orvistra/ui/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@orvistra/ui/ui/select";
import { ArrowDown, ArrowUp, X } from "lucide-react";
import { type ReactNode, useMemo, useState } from "react";
import { Controller, useFieldArray } from "react-hook-form";
import { useT } from "@/lib/i18n";
import { localText } from "../../shared/catalog-rules";
import type { Catalog, Category, Spec, StoreLanguage } from "../../shared/catalog.service";
import { LoadFailed } from "../../shared/load-failed";
import { ChangeError, Fact, GroupError, Part } from "../../shared/parts";
import { type CategoryValues, currencyChoices, MAX_CHOICES, SPEC_TYPES, type SpecValues } from "./settings.schema";
import { useCatalogForm, useCategories, useCategoryForm, useSettings, useSpecForm, useSpecs } from "./use-settings";

/**
 * The catalog's settings (commerce/catalog.md): the store's currency and stock rule (the
 * account's owner and admins), then its categories and its specs (anyone in the workspace).
 * The links come from the route. UI only; see useSettings.
 */
export function CatalogSettingsPage({ workspaceId, back, websiteLink }: { workspaceId: string; back: (label: string) => ReactNode; websiteLink?: (label: string) => ReactNode }) {
  const { t } = useT();
  const { catalog, categories, specs } = useSettings(workspaceId);

  if (catalog.isPending) return <PageLoader label={t("catalog.settings.loading")} />;
  if (catalog.isError) return <LoadFailed error={catalog.error} what={t("catalog.settings.loadFailed")} retry={() => void catalog.refetch()} websiteLink={websiteLink} />;
  const { languages } = catalog.data;

  return (
    <div className="max-w-3xl space-y-6">
      <div>{back(t("catalog.product.back"))}</div>
      <header className="space-y-2">
        <h1 className="font-display text-2xl font-semibold">{t("catalog.settings.title")}</h1>
        <p className="max-w-prose text-muted-foreground">{t("catalog.settings.intro")}</p>
      </header>
      <StoreCard workspaceId={workspaceId} catalog={catalog.data} />
      {categories.isError ? (
        <LoadFailed error={categories.error} what={t("catalog.categories.loadFailed")} retry={() => void categories.refetch()} />
      ) : (
        <CategoriesCard workspaceId={workspaceId} categories={categories.data} languages={languages} />
      )}
      {specs.isError ? <LoadFailed error={specs.error} what={t("catalog.specs.loadFailed")} retry={() => void specs.refetch()} /> : <SpecsCard workspaceId={workspaceId} specs={specs.data} languages={languages} />}
    </div>
  );
}

/** The store's currency, low-stock number and language rule: a locked summary, changed by the account's owner and admins. */
function StoreCard({ workspaceId, catalog }: { workspaceId: string; catalog: Catalog }) {
  const { t, locale } = useT();
  // A store with no currency opens its form at once: nothing can be priced before it.
  const [editing, setEditing] = useState(catalog.canManage && catalog.currency === null);
  const currencyName = catalog.currency ? `${new Intl.DisplayNames(locale, { type: "currency" }).of(catalog.currency) ?? catalog.currency} (${catalog.currency})` : t("catalog.store.currency.none");
  return (
    <Part
      id="catalog-store"
      title={t("catalog.store.title")}
      action={
        catalog.canManage &&
        !editing && (
          <Button variant="outline" size="sm" onClick={() => setEditing(true)}>
            {t("catalog.edit")}
          </Button>
        )
      }
    >
      {editing ? (
        <StoreForm workspaceId={workspaceId} catalog={catalog} onClose={() => setEditing(false)} />
      ) : (
        <>
          <dl className="divide-y divide-border">
            <Fact label={t("catalog.store.currency")}>{currencyName}</Fact>
            <Fact label={t("catalog.store.lowStock")}>{catalog.lowStock === null ? t("catalog.store.lowStock.none") : new Intl.NumberFormat(locale).format(catalog.lowStock)}</Fact>
            {catalog.languages.length > 1 && <Fact label={t("catalog.store.textInAll")}>{t(catalog.textInAll ? "catalog.store.textInAll.all" : "catalog.store.textInAll.one")}</Fact>}
          </dl>
          {!catalog.canManage && <p className="text-sm text-muted-foreground">{t("catalog.store.memberOnly")}</p>}
        </>
      )}
    </Part>
  );
}

function StoreForm({ workspaceId, catalog, onClose }: { workspaceId: string; catalog: Catalog; onClose: () => void }) {
  const { t, locale } = useT();
  const { form, submit, pending, error } = useCatalogForm(workspaceId, catalog, onClose);
  const { errors } = form.formState;
  const currencies = useMemo(() => currencyChoices(locale), [locale]);
  const currencyHint = t(catalog.currencyOpen ? "catalog.store.currency.hint" : "catalog.store.currency.fixed");
  return (
    <form className="space-y-5" onSubmit={submit} noValidate>
      <Controller
        control={form.control}
        name="currency"
        render={({ field }) => (
          <Field id="catalog-currency" label={t("catalog.store.currency")} hint={currencyHint} error={errors.currency}>
            <Select value={field.value} onValueChange={field.onChange} disabled={!catalog.currencyOpen}>
              <SelectTrigger {...fieldAria("catalog-currency", { hint: currencyHint, error: errors.currency })} className="w-72">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {currencies.map((currency) => (
                  <SelectItem key={currency.code} value={currency.code}>
                    {currency.name} ({currency.code})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        )}
      />
      <TextField id="catalog-low-stock" label={t("catalog.store.lowStock")} hint={t("catalog.store.lowStock.hint")} inputMode="numeric" dir="ltr" className="w-32" error={errors.lowStock} {...form.register("lowStock")} />
      {catalog.languages.length > 1 && (
        <Controller
          control={form.control}
          name="textInAll"
          render={({ field }) => (
            <div className="flex min-h-11 items-center gap-2.5">
              <Checkbox id="catalog-text-in-all" checked={field.value} onCheckedChange={(checked) => field.onChange(checked === true)} />
              <Label htmlFor="catalog-text-in-all" className="text-[15px] font-normal">
                {t("catalog.store.textInAll.label")}
              </Label>
            </div>
          )}
        />
      )}
      <FormError error={errors.root} />
      <ChangeError error={errors.root ? null : error} />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" loading={pending}>
          {t("catalog.done")}
        </Button>
        {/* Nothing to go back to before a currency is chosen. */}
        {catalog.currency !== null && (
          <Button type="button" variant="outline" disabled={pending} onClick={onClose}>
            {t("common.cancel")}
          </Button>
        )}
      </div>
    </form>
  );
}

/** A row of one of the store's lists: its name and what is said of it, then moving, editing and removing. */
function ListRow({ name, note, at, count, busy, onMove, onEdit, onRemove }: { name: string; note: ReactNode; at: number; count: number; busy: boolean; onMove: (by: -1 | 1) => void; onEdit: () => void; onRemove: () => void }) {
  const { t } = useT();
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 py-3">
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <span className="font-medium">{name}</span>
        {note}
      </div>
      <div className="flex gap-1">
        <Button variant="ghost" size="icon-sm" disabled={busy || at === 0} aria-label={t("catalog.moveUp", { name })} onClick={() => onMove(-1)}>
          <ArrowUp aria-hidden />
        </Button>
        <Button variant="ghost" size="icon-sm" disabled={busy || at === count - 1} aria-label={t("catalog.moveDown", { name })} onClick={() => onMove(1)}>
          <ArrowDown aria-hidden />
        </Button>
        <Button variant="outline" size="sm" disabled={busy} aria-label={t("catalog.editNamed", { name })} onClick={onEdit}>
          {t("catalog.edit")}
        </Button>
        <Button variant="ghost" size="sm" disabled={busy} aria-label={t("catalog.removeNamed", { name })} onClick={onRemove}>
          {t("catalog.remove")}
        </Button>
      </div>
    </li>
  );
}

function NameInputs({ languages, label, register, error }: { languages: readonly StoreLanguage[]; label: (language: StoreLanguage) => string; register: (language: StoreLanguage) => object; error?: { message?: string } }) {
  return (
    <div className="space-y-4">
      {languages.map((language) => (
        <TextField key={language} id={`name-${language}`} label={label(language)} dir={language === "ar" ? "rtl" : "ltr"} autoComplete="off" {...register(language)} />
      ))}
      <GroupError error={error} />
    </div>
  );
}

function CategoriesCard({ workspaceId, categories, languages }: { workspaceId: string; categories: readonly Category[] | undefined; languages: readonly StoreLanguage[] }) {
  const { t, locale } = useT();
  const list = useCategories(workspaceId, categories ?? []);
  const opened = categories?.find((category) => category.id === list.open);
  return (
    <Part
      id="catalog-categories"
      title={t("catalog.categories.title")}
      intro={t("catalog.categories.intro")}
      action={
        <Button variant="outline" size="sm" disabled={list.busy || categories === undefined} onClick={() => list.setOpen("new")}>
          {t("catalog.categories.add")}
        </Button>
      }
    >
      {categories === undefined ? (
        <p role="status" className="text-muted-foreground">
          {t("catalog.settings.loading")}
        </p>
      ) : categories.length === 0 ? (
        <p className="text-muted-foreground">{t("catalog.categories.empty")}</p>
      ) : (
        <ul className="divide-y divide-border" aria-busy={list.busy}>
          {categories.map((category, at) => (
            <ListRow
              key={category.id}
              name={localText(category.name, locale)}
              note={<span className="text-sm text-muted-foreground tabular-nums">{t("catalog.categories.products", { count: category.products })}</span>}
              at={at}
              count={categories.length}
              busy={list.busy}
              onMove={(by) => list.order.mutate({ at, by })}
              onEdit={() => list.setOpen(category.id)}
              onRemove={() => list.remove.mutate(category.id)}
            />
          ))}
        </ul>
      )}
      <ChangeError error={list.open === null ? (list.remove.error ?? list.order.error) : null} />
      <Dialog open={list.open !== null} onOpenChange={(next) => !next && !list.save.isPending && list.setOpen(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t(opened ? "catalog.categories.edit" : "catalog.categories.new")}</DialogTitle>
            <DialogDescription>{t("catalog.categories.dialog")}</DialogDescription>
          </DialogHeader>
          {list.open !== null && <CategoryForm key={list.open} category={opened} languages={languages} pending={list.save.isPending} error={list.save.error} onCancel={() => list.setOpen(null)} onDone={(values) => list.save.mutate(values)} />}
        </DialogContent>
      </Dialog>
    </Part>
  );
}

function CategoryForm({ category, languages, pending, error, onCancel, onDone }: { category: Category | undefined; languages: readonly StoreLanguage[]; pending: boolean; error: unknown; onCancel: () => void; onDone: (values: CategoryValues) => void }) {
  const { t } = useT();
  const form = useCategoryForm(category);
  const { errors } = form.formState;
  return (
    <form className="space-y-4" onSubmit={form.handleSubmit(onDone)} noValidate>
      <NameInputs languages={languages} label={(language) => t(`catalog.name.${language}`)} register={(language) => form.register(`name.${language}`)} error={errors.name?.root ?? errors.name?.en ?? errors.name?.ar} />
      <ChangeError error={error} />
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

function SpecsCard({ workspaceId, specs, languages }: { workspaceId: string; specs: readonly Spec[] | undefined; languages: readonly StoreLanguage[] }) {
  const { t, locale } = useT();
  const list = useSpecs(workspaceId, specs ?? []);
  const opened = specs?.find((spec) => spec.id === list.open);
  return (
    <Part
      id="catalog-specs"
      title={t("catalog.specs.title")}
      intro={t("catalog.specs.settings.intro")}
      action={
        <Button variant="outline" size="sm" disabled={list.busy || specs === undefined} onClick={() => list.setOpen("new")}>
          {t("catalog.specs.add")}
        </Button>
      }
    >
      {specs === undefined ? (
        <p role="status" className="text-muted-foreground">
          {t("catalog.settings.loading")}
        </p>
      ) : specs.length === 0 ? (
        <p className="text-muted-foreground">{t("catalog.specs.empty")}</p>
      ) : (
        <ul className="divide-y divide-border" aria-busy={list.busy}>
          {specs.map((spec, at) => (
            <ListRow
              key={spec.id}
              name={localText(spec.name, locale)}
              note={
                <>
                  <Badge variant="off">{t(`catalog.spec.type.${spec.type}`)}</Badge>
                  {spec.filterable && <Badge variant="info">{t("catalog.spec.filterable")}</Badge>}
                </>
              }
              at={at}
              count={specs.length}
              busy={list.busy}
              onMove={(by) => list.order.mutate({ at, by })}
              onEdit={() => list.setOpen(spec.id)}
              onRemove={() => list.remove.mutate(spec.id)}
            />
          ))}
        </ul>
      )}
      <ChangeError error={list.open === null ? (list.remove.error ?? list.order.error) : null} />
      <Dialog open={list.open !== null} onOpenChange={(next) => !next && !list.save.isPending && list.setOpen(null)}>
        <DialogContent className="flex max-h-[90dvh] flex-col sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{t(opened ? "catalog.spec.edit" : "catalog.spec.new")}</DialogTitle>
            <DialogDescription>{t("catalog.spec.dialog")}</DialogDescription>
          </DialogHeader>
          {list.open !== null && <SpecForm key={list.open} spec={opened} languages={languages} pending={list.save.isPending} error={list.save.error} onCancel={() => list.setOpen(null)} onDone={(values) => list.save.mutate(values)} />}
        </DialogContent>
      </Dialog>
    </Part>
  );
}

function SpecForm({ spec, languages, pending, error, onCancel, onDone }: { spec: Spec | undefined; languages: readonly StoreLanguage[]; pending: boolean; error: unknown; onCancel: () => void; onDone: (values: SpecValues) => void }) {
  const { t } = useT();
  const form = useSpecForm(spec);
  const choices = useFieldArray({ control: form.control, name: "choices" });
  const { errors } = form.formState;
  const type = form.watch("type");
  const typeHint = t(spec ? "catalog.spec.type.fixed" : "catalog.spec.type.hint");
  return (
    <form className="flex min-h-0 flex-col gap-4" onSubmit={form.handleSubmit(onDone)} noValidate>
      <div className="relative min-h-0 space-y-4 overflow-y-auto pe-1">
        <NameInputs languages={languages} label={(language) => t(`catalog.name.${language}`)} register={(language) => form.register(`name.${language}`)} error={errors.name?.root ?? errors.name?.en ?? errors.name?.ar} />
        <Controller
          control={form.control}
          name="type"
          render={({ field }) => (
            <Field id="spec-type" label={t("catalog.spec.type")} hint={typeHint}>
              <Select value={field.value} onValueChange={field.onChange} disabled={spec !== undefined}>
                <SelectTrigger {...fieldAria("spec-type", { hint: typeHint })} className="w-56">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SPEC_TYPES.map((one) => (
                    <SelectItem key={one} value={one}>
                      {t(`catalog.spec.type.${one}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          )}
        />
        {type === "choice" && (
          <>
            <fieldset className="space-y-2">
              <legend className="mb-1.5 text-sm font-medium">{t("catalog.spec.choices")}</legend>
              <ul className="space-y-2">
                {choices.fields.map((choice, at) => (
                  <li key={choice.id} className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {languages.map((language) => (
                        <Input key={language} aria-label={t(`catalog.spec.choice.${language}`, { n: at + 1 })} placeholder={t(`catalog.language.${language}`)} dir={language === "ar" ? "rtl" : "ltr"} className="w-48" autoComplete="off" {...form.register(`choices.${at}.label.${language}`)} />
                      ))}
                      <Button type="button" variant="ghost" size="icon-sm" aria-label={t("catalog.spec.choice.remove", { n: at + 1 })} onClick={() => choices.remove(at)}>
                        <X aria-hidden />
                      </Button>
                    </div>
                    <GroupError error={errors.choices?.[at]?.label?.root ?? errors.choices?.[at]?.label?.en ?? errors.choices?.[at]?.label?.ar} />
                  </li>
                ))}
              </ul>
              <GroupError error={errors.choices?.root ?? (errors.choices as { message?: string } | undefined)} />
              <Button type="button" variant="outline" size="sm" disabled={choices.fields.length >= MAX_CHOICES} onClick={() => choices.append({ label: { en: "", ar: "" } })}>
                {t("catalog.spec.choice.add")}
              </Button>
            </fieldset>
            <Controller
              control={form.control}
              name="filterable"
              render={({ field }) => (
                <div className="flex min-h-11 items-center gap-2.5">
                  <Checkbox id="spec-filterable" checked={field.value} onCheckedChange={(checked) => field.onChange(checked === true)} />
                  <Label htmlFor="spec-filterable" className="text-[15px] font-normal">
                    {t("catalog.spec.filterable.label")}
                  </Label>
                </div>
              )}
            />
          </>
        )}
      </div>
      <ChangeError error={error} />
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
