import { useWatch } from "react-hook-form";
import { useT } from "@/lib/i18n";
import { type ContentValues, type FieldNode, itemTitle } from "./edit-entry.schema";

/**
 * Read-only view of part of the entry, shown while it is locked. Rendering only.
 * One row per field: its name in a label column, its value beside it (stacked on phones).
 * Texts show English and Arabic on their own lines, each with a language tag. Empty values
 * say so, as publishing needs them filled.
 */

function useLabels() {
  const { t, has } = useT();
  const labelOr = (key: string, fallback: string) => (has(key) ? t(key) : fallback);
  return {
    field: (name: string) => labelOr(`cms.field.${name}`, name),
    option: (option: string) => labelOr(`cms.option.${option}`, option),
  };
}

function Empty() {
  const { t } = useT();
  return <span className="text-muted-foreground italic">{t("cms.editor.empty")}</span>;
}

function Text({ value, lang, long }: { value: unknown; lang?: "en" | "ar"; long?: boolean }) {
  const text = typeof value === "string" ? value.trim() : "";
  if (!text) return <Empty />;
  return (
    <span lang={lang} dir={lang === "ar" ? "rtl" : "ltr"} className={long ? "line-clamp-3" : "line-clamp-1 break-all"}>
      {text}
    </span>
  );
}

function LanguageLine({ tag, value, lang, long }: { tag: string; value: unknown; lang: "en" | "ar"; long: boolean }) {
  return (
    <div className="flex items-baseline gap-3">
      <span className="w-16 shrink-0 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">{tag}</span>
      <div className="min-w-0 flex-1">
        <Text value={value} lang={lang} long={long} />
      </div>
    </div>
  );
}

const MAX_CHIPS = 6;

function Value({ node, value, name }: { node: FieldNode; value: unknown; name: string }) {
  const { t, locale } = useT();
  const labels = useLabels();
  switch (node.kind) {
    case "localized": {
      const v = (value ?? {}) as { en?: unknown; ar?: unknown };
      return (
        <div className="space-y-1.5">
          <LanguageLine tag={t("cms.editor.english")} value={v.en} lang="en" long={node.long} />
          <LanguageLine tag={t("cms.editor.arabic")} value={v.ar} lang="ar" long={node.long} />
        </div>
      );
    }
    case "text":
      return <Text value={value} long={node.long} />;
    case "number":
      return typeof value === "number" ? <span className="tabular-nums">{new Intl.NumberFormat(locale).format(value)}</span> : <Empty />;
    case "boolean":
      return <span>{t(value === true ? "cms.editor.yes" : "cms.editor.no")}</span>;
    case "enum":
      return <span>{labels.option(String(value))}</span>;
    case "fixed":
      return null;
    case "array": {
      const items = Array.isArray(value) ? value : [];
      if (items.length === 0) return <Empty />;
      const titles = items.map(
        (item, index) => itemTitle(node.item, item, locale) ?? t("cms.editor.item", { label: labels.field(name), n: String(index + 1) }),
      );
      return (
        <ul className="flex flex-wrap gap-1.5">
          {titles.slice(0, MAX_CHIPS).map((title, index) => (
            <li key={index} className="max-w-60 truncate rounded-full bg-subtle px-2.5 py-1 text-xs font-medium">
              {title}
            </li>
          ))}
          {titles.length > MAX_CHIPS && (
            <li className="rounded-full px-1 py-1 text-xs text-muted-foreground">
              {t("cms.editor.more", { n: String(titles.length - MAX_CHIPS) })}
            </li>
          )}
        </ul>
      );
    }
    case "object":
      return (
        <div className="rounded-lg bg-subtle px-4 py-1">
          <ObjectSummary node={node} value={value} />
        </div>
      );
  }
}

function ObjectSummary({ node, value }: { node: Extract<FieldNode, { kind: "object" }>; value: unknown }) {
  const labels = useLabels();
  const fields = (value ?? {}) as Record<string, unknown>;
  return (
    <dl className="divide-y divide-divider">
      {node.fields
        .filter(([, child]) => child.kind !== "fixed")
        .map(([name, child]) => (
          <div
            key={name}
            className={
              child.kind === "object"
                ? "space-y-2 py-3"
                : "grid gap-1.5 py-3 sm:grid-cols-[minmax(0,10rem)_minmax(0,1fr)] sm:gap-4"
            }
          >
            <dt className="text-[13px] font-medium text-muted-foreground">{labels.field(name)}</dt>
            <dd className="min-w-0 text-sm">
              <Value node={child} value={fields[name]} name={name} />
            </dd>
          </div>
        ))}
    </dl>
  );
}

/** The summary of the object at `path` ("" for the entry's own top-level fields). */
export function ContentSummary({ path, node }: { path: string; node: Extract<FieldNode, { kind: "object" }> }) {
  const all = useWatch<ContentValues>();
  const value = path ? path.split(".").reduce<unknown>((at, key) => (at as Record<string, unknown> | undefined)?.[key], all) : all;
  return (
    <div className="-my-3">
      <ObjectSummary node={node} value={value} />
    </div>
  );
}
