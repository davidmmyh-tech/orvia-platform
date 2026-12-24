import { customPagePath, isRichLink, type Language } from "@orvistra/templates";
import { Field, fieldAria } from "@orvistra/ui/app/form-field";
import { Button } from "@orvistra/ui/ui/button";
import { Input } from "@orvistra/ui/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@orvistra/ui/ui/select";
import { useQuery } from "@tanstack/react-query";
import { useId, useState } from "react";
import { PictureTile } from "@/lib/files/picture-tile";
import { useT } from "@/lib/i18n";
import { localText } from "@/modules/catalog";
import { pagesQuery } from "../../shared/pages-queries";
import type { Canvas } from "./canvas";
import type { ElementInfo } from "./element-rules";

export interface FieldsProps {
  workspaceId: string;
  canvas: Canvas;
  element: ElementInfo;
  /** The language of the page being edited: names of products and pages are shown in it. */
  language: Language;
}

const STORE_PATHS = [
  ["/products", "pages.link.products"],
  ["/", "site.editor.page.home"],
  ["/about", "site.editor.page.about"],
  ["/contact", "site.editor.page.contact"],
  ["/policies/returns", "site.editor.page.returns"],
  ["/policies/shipping", "site.editor.page.shipping"],
] as const;
const OTHER = "__other__";
const LABEL_MAX = 80;
/** As the API cuts it (`PAGE_BOUNDS.alt`). */
const ALT_MAX = 160;

/** A button's words, and where a button or a link leads: a page of the store, another custom page, or an address. */
export function LinkFields({ workspaceId, canvas, element, language }: FieldsProps) {
  const { t } = useT();
  const id = useId();
  const pages = useQuery(pagesQuery(workspaceId)).data?.items ?? [];
  const href = element.attributes.href ?? "";
  const [text, setText] = useState(() => canvas.textOf());
  const [address, setAddress] = useState(href);
  const known: Array<{ path: string; label: string }> = [
    ...STORE_PATHS.map(([path, label]) => ({ path, label: t(label) })),
    ...pages.map((page) => ({
      path: customPagePath(page.slug),
      label: localText(page.title, language),
    })),
  ];
  const [typed, setTyped] = useState(false);
  const other = typed || !known.some(({ path }) => path === href);
  const wrong = address !== "" && !isRichLink(address);
  const hint = t("pages.link.address.hint");
  return (
    <>
      <Field id={`${id}-text`} label={t("pages.link.text")}>
        <Input
          id={`${id}-text`}
          dir="auto"
          value={text}
          maxLength={LABEL_MAX}
          onChange={(event) => {
            setText(event.target.value);
            canvas.setText(event.target.value);
          }}
        />
      </Field>
      <Field id={`${id}-to`} label={t("pages.link.to")}>
        <Select
          value={other ? OTHER : href}
          onValueChange={(next) => {
            setTyped(next === OTHER);
            if (next !== OTHER) canvas.setAttribute("href", next);
          }}
        >
          <SelectTrigger id={`${id}-to`} className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {known.map(({ path, label }) => (
              <SelectItem key={path} value={path}>
                {label}
              </SelectItem>
            ))}
            <SelectItem value={OTHER}>{t("pages.link.other")}</SelectItem>
          </SelectContent>
        </Select>
      </Field>
      {other && (
        <Field
          id={`${id}-address`}
          label={t("pages.link.address")}
          hint={hint}
          error={wrong ? { message: "pages.link.address.invalid" } : undefined}
        >
          <Input
            {...fieldAria(`${id}-address`, { hint, error: wrong ? {} : undefined })}
            dir="ltr"
            inputMode="url"
            placeholder="https://"
            value={address}
            onChange={(event) => {
              const next = event.target.value.trim();
              setTyped(true);
              setAddress(next);
              // Kept only once it is whole: the page never holds half an address.
              if (isRichLink(next)) canvas.setAttribute("href", next);
            }}
          />
        </Field>
      )}
    </>
  );
}

/** A picture of the workspace's files, and what it shows in words. */
export function PictureFields({
  workspaceId,
  canvas,
  element,
  onAskPicture,
}: FieldsProps & { onAskPicture: () => void }) {
  const { t } = useT();
  const id = useId();
  const file = element.attributes["data-file"];
  const [alt, setAlt] = useState(element.attributes.alt ?? "");
  const hint = t("pages.picture.alt.hint");
  return (
    <>
      <div className="flex items-center gap-3">
        {file ? (
          <PictureTile workspaceId={workspaceId} fileId={file} name={alt || null} />
        ) : (
          <span
            aria-hidden
            className="size-16 shrink-0 rounded-lg border border-dashed border-border bg-subtle"
          />
        )}
        <Button type="button" variant="outline" size="sm" onClick={onAskPicture}>
          {t(file ? "site.editor.picture.change" : "site.editor.picture.choose")}
        </Button>
      </div>
      <Field id={`${id}-alt`} label={t("pages.picture.alt")} hint={hint}>
        <Input
          {...fieldAria(`${id}-alt`, { hint })}
          dir="auto"
          maxLength={ALT_MAX}
          value={alt}
          onChange={(event) => {
            setAlt(event.target.value);
            canvas.setAttribute("alt", event.target.value);
          }}
        />
      </Field>
    </>
  );
}
