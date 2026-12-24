import { type FormMessage, useFormMessage } from "@orvistra/ui/app/form-field";
import { Badge } from "@orvistra/ui/ui/badge";
import { Button } from "@orvistra/ui/ui/button";
import { type Field, SOCIAL_NAMES, type SocialLink, socialOffers } from "@orvistra/templates";
import { ArrowDown, ArrowUp, Pencil, Plus, Trash2 } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { useT } from "@/lib/i18n";
import { emptyItem, isUntranslated, itemFields, itemTitle, moved } from "./editor.schema";
import { type InputContext, SettingInput } from "./setting-input";
import type { Template } from "../../shared/template";

type Item = Record<string, unknown>;

/**
 * A list setting (sites/editor.md): a summary row per item, and one item open at a time with
 * Done and Cancel. Each change shows in the preview as it is typed; Cancel puts the item back as
 * it was when it was opened, and takes a just-added item away. A new item opens at once. The list
 * is saved when the item is done with, so an item half written is never on the store. UI only.
 */
export function ListInput({
  template,
  field,
  value,
  onChange,
  error,
  context,
}: {
  template: Template;
  field: Field;
  value: unknown;
  onChange: (value: Item[]) => void;
  error?: FormMessage;
  context: InputContext;
}) {
  const { t, locale } = useT();
  const id = useId();
  const items = Array.isArray(value) ? (value as Item[]) : [];
  const fields = itemFields(template, field);
  const errorText = useFormMessage(error);
  /** The open item, with what it was before (null: it was just added). */
  const [open, setOpen] = useState<{ index: number; before: Item | null } | null>(null);
  const { hold, commit } = context;
  const begin = (index: number, before: Item | null) => {
    hold(field.path, true);
    setOpen({ index, before });
  };
  // The group was closed with an item open: what the preview shows is kept.
  useEffect(
    () => () => {
      hold(field.path, false);
      commit();
    },
    [hold, commit, field.path],
  );
  const full = field.max !== undefined && items.length >= field.max;
  const label = field.label[locale];

  const set = (next: Item[], commit = true) => {
    onChange(next);
    if (commit) context.commit();
  };
  const close = (keep: boolean) => {
    if (!open) return;
    hold(field.path, false);
    if (!keep)
      set(
        open.before === null
          ? items.filter((_, index) => index !== open.index)
          : items.map((item, index) => (index === open.index ? open.before! : item)),
      );
    else context.commit();
    setOpen(null);
  };
  const titleField = fields.find((sub) => sub.key === field.itemTitle);
  const nameOf = (item: Item, index: number) =>
    itemTitle(item, field, context.language, titleField, locale) ||
    t("site.editor.list.item", { number: index + 1 });
  const needsText = (item: Item) =>
    fields.some(
      (sub) =>
        (sub.kind === "text" || sub.kind === "longText") &&
        isUntranslated(item[sub.key], context.language, context.defaultLanguage),
    );
  // Links made from where the brief says the business is found: offered, added only when chosen.
  const offers =
    field.offers === "social" && !full && open === null
      ? socialOffers([...context.channels], items as unknown as SocialLink[]).slice(
          0,
          (field.max ?? Infinity) - items.length,
        )
      : [];

  return (
    <section aria-labelledby={`${id}-title`} className="space-y-2">
      <div className="flex items-center justify-between gap-3">
        <h3 id={`${id}-title`} className="text-sm font-medium">
          {label}
        </h3>
        <span className="text-[13px] tabular-nums text-muted-foreground">
          {field.max !== undefined
            ? t("site.editor.list.count", { count: items.length, max: field.max })
            : null}
        </span>
      </div>
      {items.length === 0 && (
        <p className="rounded-[10px] border border-dashed border-border px-3 py-4 text-sm text-muted-foreground">
          {t("site.editor.list.empty")}
        </p>
      )}
      <ol className="space-y-2">
        {items.map((item, index) => {
          const name = nameOf(item, index);
          return (
            <li key={index} className="rounded-[10px] border border-border">
              {open?.index === index ? (
                <div className="space-y-4 p-3">
                  {fields.map((sub) => (
                    <SettingInput
                      key={sub.key}
                      id={`${id}-${String(index)}-${sub.key}`}
                      field={sub}
                      value={item[sub.key]}
                      // Typing is shown at once and saved with Done; a choice inside an item waits for Done too.
                      onChange={(next) =>
                        set(
                          items.map((other, at) =>
                            at === index ? { ...other, [sub.key]: next } : other,
                          ),
                          false,
                        )
                      }
                      context={{ ...context, commit: () => undefined }}
                    />
                  ))}
                  <div className="flex justify-end gap-2">
                    <Button type="button" variant="ghost" size="sm" onClick={() => close(false)}>
                      {t("common.cancel")}
                    </Button>
                    <Button type="button" size="sm" onClick={() => close(true)}>
                      {t("common.done")}
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-1 py-1 ps-3 pe-1">
                  <span className="min-w-0 flex-1 truncate text-sm">{name}</span>
                  {needsText(item) && (
                    <Badge variant="warn">{t("site.editor.toTranslate", { count: 1 })}</Badge>
                  )}
                  {/* Kept in their places when they cannot be used, so the row's buttons never move. */}
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    disabled={open !== null || index === 0}
                    aria-label={t("site.editor.list.moveUp", { name })}
                    onClick={() => set(moved(items, index, -1))}
                  >
                    <ArrowUp aria-hidden />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    disabled={open !== null || index === items.length - 1}
                    aria-label={t("site.editor.list.moveDown", { name })}
                    onClick={() => set(moved(items, index, 1))}
                  >
                    <ArrowDown aria-hidden />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    disabled={open !== null}
                    aria-label={t("site.editor.list.edit", { name })}
                    onClick={() => begin(index, item)}
                  >
                    <Pencil aria-hidden />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    disabled={open !== null}
                    aria-label={t("site.editor.list.remove", { name })}
                    onClick={() => set(items.filter((_, at) => at !== index))}
                  >
                    <Trash2 aria-hidden />
                  </Button>
                </div>
              )}
            </li>
          );
        })}
      </ol>
      {errorText && (
        <p role="alert" className="text-[13px] font-semibold text-error">
          {errorText}
        </p>
      )}
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={open !== null || full}
        onClick={() => {
          set([...items, emptyItem(template, field)], false);
          begin(items.length, null);
        }}
      >
        <Plus aria-hidden />
        {t("site.editor.list.add")}
      </Button>
      {offers.length > 0 && (
        <div className="space-y-1.5 pt-1">
          <p className="text-[13px] text-muted-foreground">{t("site.editor.offer.title")}</p>
          <ul className="flex flex-wrap gap-2">
            {offers.map((offer) => (
              <li key={offer.network}>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  title={undefined}
                  onClick={() => set([...items, offer as unknown as Item])}
                >
                  <Plus aria-hidden />
                  {t("site.editor.offer.add", { name: SOCIAL_NAMES[offer.network] })}
                </Button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
