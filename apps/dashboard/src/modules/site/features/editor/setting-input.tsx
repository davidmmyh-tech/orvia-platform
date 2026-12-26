import { ColorPicker } from "@orvistra/ui/app/color-picker";
import { Field as FormField, fieldAria, type FormMessage } from "@orvistra/ui/app/form-field";
import { isHex } from "@orvistra/ui/lib/color";
import { Button } from "@orvistra/ui/ui/button";
import { Input } from "@orvistra/ui/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@orvistra/ui/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@orvistra/ui/ui/select";
import { Switch } from "@orvistra/ui/ui/switch";
import { Textarea } from "@orvistra/ui/ui/textarea";
import {
  directionOf,
  type Field,
  type Language,
  type Link,
  type Localized,
  PAGE_KEYS,
  type PageKey,
  toPage,
} from "@orvistra/templates";
import { type ReactNode, useState } from "react";
import { FileLibraryDialog } from "@/lib/files/file-library.dialog";
import { PictureTile } from "@/lib/files/picture-tile";
import { useT } from "@/lib/i18n";
import { ModelInput } from "./model-input";
import { VideoInput } from "./video-input";
import { PAGE_LABEL } from "./place-labels";
import { isUntranslated } from "./editor.schema";
import { LANGUAGE_NAME } from "../../shared/template";

/** What an input needs from the editor around it, whatever setting it edits. */
export interface InputContext {
  workspaceId: string;
  /** The template whose settings are edited, by its key: a video asked for a setting is remembered by it. */
  template: string;
  /** The language whose text is being edited. */
  language: Language;
  /** The store's default language: a text not written in another one is shown in this one. */
  defaultLanguage: Language;
  /** Where the brief says the business is found: a list may offer links made from them. */
  channels: ReadonlyArray<{ channel: string; handle: string }>;
  fontChoices: readonly string[];
  /** The storage the account has left, for an upload from the picture picker; null when it has no limit. */
  leftBytes: number | null;
  /** A choice was made (not typing): save now. */
  commit: () => void;
  /** A list has an item open (or no longer): the list is not saved until the item is done with. */
  hold: (path: string, on: boolean) => void;
}

interface InputProps {
  id: string;
  field: Field;
  value: unknown;
  onChange: (value: unknown) => void;
  error?: FormMessage;
  /** Said under the input when there is no error: something to look at, never a refusal. */
  warning?: string;
  context: InputContext;
}

/** No choice of its own: the brand kit's value is used. A `Select` needs a value that is not empty. */
const FROM_BRAND = "__brand__";
const OTHER_ADDRESS = "__url__";

/**
 * One setting's input, by its kind (sites/editor.md): the editor knows these kinds and nothing
 * about any template. Controlled: the value comes in and each change goes out whole. A list is
 * drawn by `ListInput`, which uses this for its items' fields. UI only.
 */
export function SettingInput({ id, field, value, onChange, error, warning, context }: InputProps) {
  const { t, locale } = useT();
  const label = field.label[locale];
  const untranslated =
    (field.kind === "text" || field.kind === "longText") &&
    isUntranslated(value, context.language, context.defaultLanguage);
  // One line under the input, whatever it says: a warning or a missing translation takes the hint's place.
  const hint =
    warning ??
    (untranslated
      ? t("site.editor.untranslated", {
          language: t(LANGUAGE_NAME[context.language]),
          other: t(LANGUAGE_NAME[context.defaultLanguage]),
        })
      : field.hint?.[locale]);
  const wrap = (control: ReactNode) => (
    <FormField id={id} label={label} hint={hint} error={error}>
      {control}
    </FormField>
  );
  const aria = fieldAria(id, { hint, error });

  switch (field.kind) {
    case "text":
    case "longText": {
      // A text holds both languages; the one being edited is typed here, the other is kept as it is.
      const text = (value ?? {}) as Partial<Localized>;
      const props = {
        ...aria,
        value: text[context.language] ?? "",
        dir: directionOf(context.language),
        lang: context.language,
        // What shoppers read until this language has its own text.
        placeholder: untranslated ? (text[context.defaultLanguage] ?? "") : undefined,
        onChange: (event: { target: { value: string } }) =>
          onChange({
            en: text.en ?? "",
            ar: text.ar ?? "",
            [context.language]: event.target.value,
          }),
      };
      return wrap(field.kind === "text" ? <Input {...props} /> : <Textarea {...props} rows={5} />);
    }
    case "url":
      return wrap(
        <Input
          {...aria}
          dir="ltr"
          inputMode="url"
          placeholder="https://"
          value={typeof value === "string" ? value : ""}
          onChange={(event) => onChange(event.target.value.trim())}
        />,
      );
    case "toggle":
      return (
        <div className="flex items-center justify-between gap-4">
          <label htmlFor={id} className="text-sm font-medium">
            {label}
          </label>
          <Switch
            id={id}
            checked={value === true}
            onCheckedChange={(checked) => {
              onChange(checked);
              context.commit();
            }}
          />
        </div>
      );
    case "choice":
      return wrap(
        <Select
          value={typeof value === "string" ? value : ""}
          onValueChange={(next) => {
            onChange(next);
            context.commit();
          }}
        >
          <SelectTrigger {...aria} className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {(field.options ?? []).map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label[locale]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>,
      );
    case "font":
      return wrap(
        <Select
          value={typeof value === "string" && value ? value : FROM_BRAND}
          onValueChange={(next) => {
            onChange(next === FROM_BRAND ? null : next);
            context.commit();
          }}
        >
          <SelectTrigger {...aria} className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={FROM_BRAND}>{t("site.editor.fromBrand")}</SelectItem>
            {/* A font chosen before the list changed stays offered, so the control shows what is saved. */}
            {[
              ...new Set([
                ...context.fontChoices,
                ...(typeof value === "string" && value ? [value] : []),
              ]),
            ].map((font) => (
              <SelectItem key={font} value={font}>
                {font}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>,
      );
    case "color":
      return wrap(
        <ColorInput
          aria={aria}
          label={label}
          value={typeof value === "string" ? value : null}
          onChange={onChange}
          commit={context.commit}
        />,
      );
    case "link":
      return wrap(
        <LinkInput
          aria={aria}
          label={label}
          value={value as Link | undefined}
          onChange={onChange}
          commit={context.commit}
        />,
      );
    case "picture":
      return wrap(
        <PictureInput
          id={id}
          label={label}
          value={typeof value === "string" ? value : null}
          onChange={onChange}
          context={context}
        />,
      );
    case "model":
      return wrap(
        <ModelInput
          id={id}
          label={label}
          value={typeof value === "string" ? value : null}
          onChange={onChange}
          context={context}
        />,
      );
    case "video":
      return wrap(
        <VideoInput
          id={id}
          label={label}
          path={field.path}
          ratio={field.ratio}
          value={typeof value === "string" ? value : null}
          onChange={onChange}
          context={context}
        />,
      );
    case "list":
    case "menu":
      // A list is never an item of a list, and a group draws its lists with ListInput and the menu's order with MenuInput.
      return null;
  }
}

type Aria = ReturnType<typeof fieldAria>;

/** A colour: picked by eye or typed as a hex code, or left to the brand kit. The picker and the code stay in step. */
function ColorInput({
  aria,
  label,
  value,
  onChange,
  commit,
}: {
  aria: Aria;
  label: string;
  value: string | null;
  onChange: (value: string | null) => void;
  commit: () => void;
}) {
  const { t } = useT();
  // What is typed is kept as typed; it becomes the value only once it is a whole colour.
  const [typed, setTyped] = useState(value ?? "");
  const [seen, setSeen] = useState(value);
  if (value !== seen) {
    setSeen(value);
    if ((value ?? "") !== typed.toUpperCase()) setTyped(value ?? "");
  }
  const set = (hex: string | null) => {
    setSeen(hex);
    onChange(hex);
  };
  return (
    <div className="flex items-center gap-2">
      <Popover onOpenChange={(open) => !open && commit()}>
        <PopoverTrigger asChild>
          <button
            type="button"
            aria-label={t("site.editor.color.pick", { label })}
            className="size-9 shrink-0 rounded-[10px] border border-border outline-none focus-visible:ring-4 focus-visible:ring-ring"
            // The colour is the merchant's own, so it is set in place, not from the theme.
            style={
              value
                ? { backgroundColor: value }
                : {
                    backgroundImage:
                      "linear-gradient(135deg, transparent 46%, var(--color-border) 46% 54%, transparent 54%)",
                  }
            }
          />
        </PopoverTrigger>
        <PopoverContent className="w-64">
          <ColorPicker
            value={value}
            onChange={(hex) => {
              setTyped(hex);
              set(hex);
            }}
          />
        </PopoverContent>
      </Popover>
      <Input
        {...aria}
        dir="ltr"
        className="font-mono"
        placeholder={t("site.editor.fromBrand")}
        value={typed}
        maxLength={7}
        onChange={(event) => {
          const text = event.target.value.trim();
          setTyped(text);
          const hex = (text.startsWith("#") ? text : `#${text}`).toUpperCase();
          if (text === "") set(null);
          else if (isHex(hex)) set(hex);
        }}
        onBlur={() => {
          // A code left half typed goes back to the colour that is set.
          setTyped(value ?? "");
          commit();
        }}
      />
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className={value ? undefined : "invisible"}
        onClick={() => {
          setTyped("");
          set(null);
          commit();
        }}
      >
        {t("site.editor.color.clear")}
      </Button>
    </div>
  );
}

/** Where a button leads: one of the store's own pages, or another address (https, mailto or tel; the template's schema checks it). */
function LinkInput({
  aria,
  label,
  value,
  onChange,
  commit,
}: {
  aria: Aria;
  label: string;
  value: Link | undefined;
  onChange: (value: Link) => void;
  commit: () => void;
}) {
  const { t } = useT();
  const link = value ?? toPage("home");
  return (
    <div className="space-y-2">
      <Select
        value={link.kind === "page" ? link.page : OTHER_ADDRESS}
        onValueChange={(next) => {
          if (next === OTHER_ADDRESS) return onChange({ kind: "url", url: "" });
          onChange(toPage(next as PageKey));
          commit();
        }}
      >
        <SelectTrigger {...aria} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {PAGE_KEYS.map((page) => (
            <SelectItem key={page} value={page}>
              {t(PAGE_LABEL[page])}
            </SelectItem>
          ))}
          <SelectItem value={OTHER_ADDRESS}>{t("site.editor.link.other")}</SelectItem>
        </SelectContent>
      </Select>
      {link.kind === "url" && (
        <Input
          dir="ltr"
          inputMode="url"
          aria-label={t("site.editor.link.address", { label })}
          placeholder="https://"
          value={link.url}
          onChange={(event) => onChange({ kind: "url", url: event.target.value.trim() })}
        />
      )}
    </div>
  );
}

/** A picture: one of the workspace's files, chosen from the library or uploaded there. The setting holds the file's id. */
function PictureInput({
  id,
  label,
  value,
  onChange,
  context,
}: {
  id: string;
  label: string;
  value: string | null;
  onChange: (value: string | null) => void;
  context: InputContext;
}) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const set = (fileId: string | null) => {
    onChange(fileId);
    context.commit();
  };
  return (
    <div className="flex items-center gap-3">
      {value ? (
        <PictureTile workspaceId={context.workspaceId} fileId={value} name={label} />
      ) : (
        <span
          aria-hidden
          className="size-16 shrink-0 rounded-lg border border-dashed border-border bg-subtle"
        />
      )}
      <div className="flex flex-wrap gap-2">
        <Button id={id} type="button" variant="outline" size="sm" onClick={() => setOpen(true)}>
          {t(value ? "site.editor.picture.change" : "site.editor.picture.choose")}
        </Button>
        {/* Kept in its place when there is nothing to remove, so the row does not move. */}
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className={value ? undefined : "invisible"}
          aria-label={t("site.editor.picture.remove", { label })}
          onClick={() => set(null)}
        >
          {t("site.editor.remove")}
        </Button>
      </div>
      <FileLibraryDialog
        open={open}
        onOpenChange={setOpen}
        workspaceId={context.workspaceId}
        max={1}
        alreadyAdded={value ? [value] : []}
        leftBytes={context.leftBytes}
        onAdd={(files) => files[0] && set(files[0].id)}
      />
    </div>
  );
}
