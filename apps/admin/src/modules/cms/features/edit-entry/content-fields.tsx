import { useFormMessage } from "@orvia/ui/app/form-field";
import { Badge } from "@orvia/ui/ui/badge";
import { Button } from "@orvia/ui/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@orvia/ui/ui/card";
import { Input } from "@orvia/ui/ui/input";
import { Label } from "@orvia/ui/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@orvia/ui/ui/select";
import { Switch } from "@orvia/ui/ui/switch";
import { Textarea } from "@orvia/ui/ui/textarea";
import { ArrowDown, ArrowUp, Check, Pencil, Plus, Trash2 } from "lucide-react";
import { Controller, get, useFieldArray, useFormContext, useFormState, useWatch } from "react-hook-form";
import { useT } from "@/lib/i18n";
import { ContentSummary } from "./content-summary";
import { type ContentValues, type FieldNode, itemTitle } from "./edit-entry.schema";
import { type PieceEditor, usePieceEditor } from "./use-piece-editor";

/**
 * The entry's fields, rendered from its schema (describeSchema). Rendering only: values,
 * validation and saving are in useEditEntry, opening and closing pieces in usePieceEditor.
 * Each text has English and Arabic side by side. Rule: a list never shows every item's
 * inputs at once; it shows a summary row per item and opens one item to edit.
 */

const idOf = (path: string) => `cms-${path.replaceAll(".", "-")}`;

/** The field's name in the reader's language; unknown names show as they are. */
function useFieldLabel() {
  const { t, has } = useT();
  return (name: string) => {
    const key = `cms.field.${name}`;
    return has(key) ? t(key) : name;
  };
}

function ErrorText({ id, error }: { id: string; error?: { message?: string } }) {
  const text = useFormMessage(error);
  if (!text) return null;
  return (
    <p id={`${id}-error`} className="text-[13px] font-semibold text-error">
      {text}
    </p>
  );
}

function useFieldError(path: string) {
  const { errors } = useFormState<ContentValues>({ name: path });
  return get(errors, path) as { message?: string } | undefined;
}

/** One text input, short or long. */
function TextControl({ path, long, ...props }: { path: string; long: boolean; "aria-label"?: string; dir?: "ltr" | "rtl"; lang?: string }) {
  const { register } = useFormContext<ContentValues>();
  const error = useFieldError(path);
  const id = idOf(path);
  const aria = { id, "aria-invalid": error ? true : undefined, "aria-describedby": error ? `${id}-error` : undefined, ...props };
  return (
    <>
      {long ? <Textarea rows={3} {...aria} {...register(path)} /> : <Input {...aria} {...register(path)} />}
      <ErrorText id={id} error={error} />
    </>
  );
}

function LocalizedField({ path, label, long }: { path: string; label: string; long: boolean }) {
  const { t } = useT();
  const languages = [
    { lang: "en", dir: "ltr", name: t("cms.editor.english") },
    { lang: "ar", dir: "rtl", name: t("cms.editor.arabic") },
  ] as const;
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium">{label}</legend>
      <div className="grid gap-3 md:grid-cols-2">
        {languages.map(({ lang, dir, name }) => (
          <div key={lang} className="space-y-1">
            <Label htmlFor={idOf(`${path}.${lang}`)} className="text-xs font-normal text-muted-foreground">
              {name}
            </Label>
            <TextControl path={`${path}.${lang}`} long={long} lang={lang} dir={dir} aria-label={`${label} (${name})`} />
          </div>
        ))}
      </div>
    </fieldset>
  );
}

function PlainField({ path, label, long, hint }: { path: string; label: string; long: boolean; hint?: string }) {
  return (
    <div className="space-y-2">
      <Label htmlFor={idOf(path)}>{label}</Label>
      {/* Links, ids and codes are always Latin. */}
      <TextControl path={path} long={long} dir="ltr" />
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

function NumberField({ path, label }: { path: string; label: string }) {
  const { register } = useFormContext<ContentValues>();
  const error = useFieldError(path);
  const id = idOf(path);
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        type="number"
        inputMode="numeric"
        dir="ltr"
        className="max-w-40"
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        {...register(path, { valueAsNumber: true })}
      />
      <ErrorText id={id} error={error} />
    </div>
  );
}

function BooleanField({ path, label }: { path: string; label: string }) {
  const { control } = useFormContext<ContentValues>();
  const id = idOf(path);
  return (
    <Controller
      control={control}
      name={path}
      render={({ field }) => (
        <div className="flex items-center gap-3">
          <Switch id={id} checked={field.value === true} onCheckedChange={field.onChange} />
          <Label htmlFor={id}>{label}</Label>
        </div>
      )}
    />
  );
}

function EnumField({ path, label, options }: { path: string; label: string; options: string[] }) {
  const { t, has } = useT();
  const { control } = useFormContext<ContentValues>();
  const id = idOf(path);
  const optionLabel = (option: string) => {
    const key = `cms.option.${option}`;
    return has(key) ? t(key) : option;
  };
  return (
    <Controller
      control={control}
      name={path}
      render={({ field }) => (
        <div className="space-y-2">
          <Label htmlFor={id}>{label}</Label>
          <Select value={field.value as string} onValueChange={field.onChange}>
            <SelectTrigger id={id} className="w-full max-w-64">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {options.map((option) => (
                <SelectItem key={option} value={option}>
                  {optionLabel(option)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}
    />
  );
}

/** Whether any of the paths has an error. A piece with one stays open, so the error shows. */
function useHasErrors(paths: string[]) {
  const { errors } = useFormState<ContentValues>({ name: paths });
  return paths.some((path) => get(errors, path) !== undefined);
}

/** Done and Cancel for an open piece. Without a session (opened by an error), only Done. */
function OpenActions({ editor, id, paths, label }: { editor: PieceEditor; id: string; paths: string[]; label: string }) {
  const { t } = useT();
  const { trigger } = useFormContext<ContentValues>();
  const ownSession = editor.isOpen(id);
  return (
    <div className="flex gap-2">
      {ownSession && (
        <Button type="button" variant="ghost" size="sm" onClick={editor.cancel}>
          {t("cms.editor.cancel")}
        </Button>
      )}
      <Button
        type="button"
        variant="outline"
        size="sm"
        aria-label={t("cms.editor.doneLabel", { label })}
        onClick={() => void (ownSession ? editor.done() : trigger(paths))}
      >
        <Check aria-hidden />
        {t("cms.editor.done")}
      </Button>
    </div>
  );
}

function EditButton({ label, onClick }: { label: string; onClick: () => void }) {
  const { t } = useT();
  return (
    <Button type="button" variant="outline" size="sm" aria-label={t("cms.editor.editLabel", { label })} onClick={onClick}>
      <Pencil aria-hidden />
      {t("cms.editor.edit")}
    </Button>
  );
}

function NeedsFix() {
  const { t } = useT();
  return <Badge variant="bad">{t("cms.editor.needsFix")}</Badge>;
}

type ArrayNode = Extract<FieldNode, { kind: "array" }>;

/**
 * A list as summary rows. One item opens at a time to edit; the others stay one line each.
 * New items open straight away, and Cancel takes a new item away again.
 */
function ArrayField({ path, name, node }: { path: string; name: string; node: ArrayNode }) {
  const { t, locale } = useT();
  const labelOf = useFieldLabel();
  const { control } = useFormContext<ContentValues>();
  // keyName: content items have their own `id` field (agents, plans).
  const { fields, append, remove, move } = useFieldArray({ control, name: path as never, keyName: "_key" });
  const values = useWatch({ control, name: path }) as unknown[] | undefined;
  const editor = usePieceEditor();
  const itemLabel = labelOf(name);
  const full = node.max !== null && fields.length >= node.max;
  const editing = editor.openId !== null;

  const add = () => {
    const index = fields.length;
    const itemPath = `${path}.${index}`;
    append(node.empty() as never);
    editor.open(itemPath, [itemPath], { discard: () => remove(index) });
  };

  return (
    <div className="space-y-2">
      {fields.length === 0 && <p className="text-sm text-muted-foreground">{t("cms.editor.noItems")}</p>}
      {fields.length > 0 && (
        <ol className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
          {fields.map((field, index) => {
            const itemPath = `${path}.${index}`;
            return (
              <ItemRow
                key={field._key}
                path={itemPath}
                name={name}
                node={node.item}
                number={index + 1}
                label={t("cms.editor.item", { label: itemLabel, n: String(index + 1) })}
                title={itemTitle(node.item, values?.[index], locale)}
                editor={editor}
                locked={editing}
                first={index === 0}
                last={index === fields.length - 1}
                onMove={(to) => move(index, index + to)}
                onRemove={() => remove(index)}
              />
            );
          })}
        </ol>
      )}
      <Button type="button" variant="outline" size="sm" disabled={full || editing} onClick={add}>
        <Plus aria-hidden />
        {t("cms.editor.add", { label: itemLabel })}
      </Button>
    </div>
  );
}

function ItemRow({
  path,
  name,
  node,
  number,
  label,
  title,
  editor,
  locked,
  first,
  last,
  onMove,
  onRemove,
}: {
  path: string;
  name: string;
  node: FieldNode;
  number: number;
  label: string;
  title: string | null;
  editor: PieceEditor;
  /** Another item is open: order and removal wait until it closes. */
  locked: boolean;
  first: boolean;
  last: boolean;
  onMove: (by: -1 | 1) => void;
  onRemove: () => void;
}) {
  const { t } = useT();
  const hasErrors = useHasErrors([path]);
  const open = editor.isOpen(path) || hasErrors;

  if (open) {
    return (
      <li className="space-y-4 bg-card p-4 ring-2 ring-primary ring-inset">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <ItemNumber n={number} active />
            <span className="text-sm font-semibold">{label}</span>
          </div>
          <div className="flex items-center gap-2">
            {hasErrors && <NeedsFix />}
            <OpenActions editor={editor} id={path} paths={[path]} label={label} />
          </div>
        </div>
        {node.kind === "object" ? <ObjectFields path={path} node={node} /> : <NodeField path={path} name={name} label={label} node={node} />}
      </li>
    );
  }

  return (
    <li className="flex min-h-14 items-center gap-3 py-2 ps-3 pe-2">
      <ItemNumber n={number} />
      <div className="min-w-0 flex-1">
        <span className="sr-only">{label}: </span>
        {title ? (
          <span className="block truncate text-sm font-medium">{title}</span>
        ) : (
          <span className="block text-sm text-muted-foreground italic">{t("cms.editor.empty")}</span>
        )}
      </div>
      <div className="flex shrink-0 items-center">
        <Button type="button" variant="ghost" size="icon-sm" className="text-muted-foreground hover:text-foreground" aria-label={t("cms.editor.moveUp", { label })} disabled={locked || first} onClick={() => onMove(-1)}>
          <ArrowUp aria-hidden />
        </Button>
        <Button type="button" variant="ghost" size="icon-sm" className="text-muted-foreground hover:text-foreground" aria-label={t("cms.editor.moveDown", { label })} disabled={locked || last} onClick={() => onMove(1)}>
          <ArrowDown aria-hidden />
        </Button>
        <Button type="button" variant="ghost" size="icon-sm" className="text-muted-foreground hover:text-tone-bad-foreground" aria-label={t("cms.editor.remove", { label })} disabled={locked} onClick={onRemove}>
          <Trash2 aria-hidden />
        </Button>
        <span aria-hidden className="mx-1.5 h-6 w-px bg-border" />
        <EditButton label={label} onClick={() => editor.open(path, [path])} />
      </div>
    </li>
  );
}

/** The item's place in its list. */
function ItemNumber({ n, active = false }: { n: number; active?: boolean }) {
  return (
    <span
      aria-hidden
      className={`flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold tabular-nums ${active ? "bg-primary text-primary-foreground" : "bg-subtle text-muted-foreground"}`}
    >
      {n}
    </span>
  );
}

function ObjectFields({ path, node }: { path: string; node: Extract<FieldNode, { kind: "object" }> }) {
  return (
    <div className="space-y-4">
      {node.fields.map(([name, child]) => (
        <NodeField key={name} path={path ? `${path}.${name}` : name} name={name} node={child} />
      ))}
    </div>
  );
}

function NodeField({ path, name, node, label }: { path: string; name: string; node: FieldNode; label?: string }) {
  const { t } = useT();
  const labelOf = useFieldLabel();
  const text = label ?? labelOf(name);
  switch (node.kind) {
    case "localized":
      return <LocalizedField path={path} label={text} long={node.long} />;
    case "text":
      return <PlainField path={path} label={text} long={node.long} hint={name === "href" ? t("cms.hint.href") : undefined} />;
    case "number":
      return <NumberField path={path} label={text} />;
    case "boolean":
      return <BooleanField path={path} label={text} />;
    case "enum":
      return <EnumField path={path} label={text} options={node.options} />;
    case "fixed":
      return null; // a constant, such as the currency: kept, never edited
    case "array":
      return (
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">{text}</legend>
          <ArrayField path={path} name={name} node={node} />
        </fieldset>
      );
    case "object":
      return (
        <fieldset className="space-y-4 border-s-2 border-border ps-4">
          <legend className="text-sm font-semibold">{text}</legend>
          <ObjectFields path={path} node={node} />
        </fieldset>
      );
  }
}

type ObjectNode = Extract<FieldNode, { kind: "object" }>;

/** A part of the entry, locked as a summary until Edit. One section is open at a time. */
function Section({ id, title, path, node, editor }: { id: string; title: string; path: string; node: ObjectNode; editor: PieceEditor }) {
  const paths = path ? [path] : node.fields.map(([name]) => name);
  const hasErrors = useHasErrors(paths);
  const open = editor.isOpen(id) || hasErrors;
  return (
    <Card className={open ? "border-2 border-primary" : undefined}>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
        <CardTitle className="text-base">{title}</CardTitle>
        <div className="flex items-center gap-2">
          {hasErrors && <NeedsFix />}
          {open ? <OpenActions editor={editor} id={id} paths={paths} label={title} /> : <EditButton label={title} onClick={() => editor.open(id, paths)} />}
        </div>
      </CardHeader>
      <CardContent>{open ? <ObjectFields path={path} node={node} /> : <ContentSummary path={path} node={node} />}</CardContent>
    </Card>
  );
}

/**
 * The whole entry. Text sections are locked summaries until you choose Edit; lists show one
 * row per item and open one item at a time. Plain top-level fields come first, as one section.
 */
export function ContentFields({ node }: { node: FieldNode }) {
  const { t } = useT();
  const labelOf = useFieldLabel();
  const editor = usePieceEditor();
  if (node.kind !== "object") return <NodeField path="" name="" node={node} />;
  const isGroup = (child: FieldNode) => child.kind === "object" || child.kind === "array";
  const plain = node.fields.filter(([, child]) => !isGroup(child));
  const groups = node.fields.filter(([, child]) => isGroup(child));

  return (
    <div className="space-y-6">
      {plain.length > 0 && <Section id="@general" title={t("cms.editor.general")} path="" node={{ kind: "object", fields: plain }} editor={editor} />}
      {groups.map(([name, child]) =>
        child.kind === "object" ? (
          <Section key={name} id={name} title={labelOf(name)} path={name} node={child} editor={editor} />
        ) : (
          <Card key={name}>
            <CardHeader>
              <CardTitle className="text-base">{labelOf(name)}</CardTitle>
            </CardHeader>
            <CardContent>
              <ArrayField path={name} name={name} node={child as ArrayNode} />
            </CardContent>
          </Card>
        ),
      )}
    </div>
  );
}
