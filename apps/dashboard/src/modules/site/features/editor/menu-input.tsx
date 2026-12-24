import { Loader } from "@orvistra/ui/app/loader";
import { Badge } from "@orvistra/ui/ui/badge";
import { Button } from "@orvistra/ui/ui/button";
import type { Field } from "@orvistra/templates";
import { ArrowDown, ArrowUp } from "lucide-react";
import { useId } from "react";
import { useT } from "@/lib/i18n";
import { moved } from "./editor.schema";
import { menuRows, type MenuRow } from "./menu.schema";
import type { InputContext } from "./setting-input";
import { useMenuPages } from "./use-menu-pages";

const PAGE_NAME = {
  home: "site.editor.menu.home",
  products: "site.editor.menu.products",
  about: "site.editor.menu.about",
  contact: "site.editor.menu.contact",
} as const;

/**
 * The order of the store's menu (sites/templates.md, "The menu"): a row per entry, moved up or
 * down; nothing is added or removed here (a custom page joins the menu from its own settings).
 * A move is saved at once and shows in the preview. UI only.
 */
export function MenuInput({
  field,
  value,
  onChange,
  context,
}: {
  field: Field;
  value: unknown;
  onChange: (value: string[]) => void;
  context: InputContext;
}) {
  const { t, locale } = useT();
  const id = useId();
  const pages = useMenuPages(context.workspaceId);
  const order = Array.isArray(value)
    ? value.filter((key): key is string => typeof key === "string")
    : [];
  const rows = menuRows(order, pages.data?.items ?? [], context.language, context.defaultLanguage);
  const nameOf = (row: MenuRow) => ("page" in row ? t(PAGE_NAME[row.page]) : row.title);
  const move = (index: number, by: -1 | 1) => {
    onChange(moved(rows, index, by).map((row) => row.key));
    context.commit();
  };

  return (
    <section aria-labelledby={`${id}-title`} className="space-y-2">
      <h3 id={`${id}-title`} className="text-sm font-medium">
        {field.label[locale]}
      </h3>
      {field.hint && <p className="text-[13px] text-muted-foreground">{field.hint[locale]}</p>}
      {pages.isPending ? (
        <Loader label={t("site.editor.menu.loading")} />
      ) : (
        <>
          {/* The store's own entries can still be ordered when its pages could not be read. */}
          {pages.isError && (
            <p role="alert" className="flex flex-wrap items-center gap-2 text-[13px] text-error">
              {t("site.editor.menu.loadFailed")}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void pages.refetch()}
              >
                {t("common.retry")}
              </Button>
            </p>
          )}
          <ol className="space-y-2">
            {rows.map((row, index) => {
              const name = nameOf(row);
              return (
                <li
                  key={row.key}
                  className="flex items-center gap-1 rounded-[10px] border border-border py-1 ps-3 pe-1"
                >
                  <span className="min-w-0 flex-1 truncate text-sm">{name}</span>
                  {"isPublic" in row && !row.isPublic && (
                    <Badge variant="off">{t("site.editor.menu.notPublic")}</Badge>
                  )}
                  {/* Kept in their places when they cannot be used, so the row's buttons never move. */}
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    disabled={index === 0}
                    aria-label={t("site.editor.list.moveUp", { name })}
                    onClick={() => move(index, -1)}
                  >
                    <ArrowUp aria-hidden />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    disabled={index === rows.length - 1}
                    aria-label={t("site.editor.list.moveDown", { name })}
                    onClick={() => move(index, 1)}
                  >
                    <ArrowDown aria-hidden />
                  </Button>
                </li>
              );
            })}
          </ol>
        </>
      )}
    </section>
  );
}
