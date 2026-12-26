import { Field, fieldAria } from "@orvistra/ui/app/form-field";
import { Loader } from "@orvistra/ui/app/loader";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import { Input } from "@orvistra/ui/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@orvistra/ui/ui/select";
import { useId, useState } from "react";
import { useT } from "@/lib/i18n";
import { localText } from "@/modules/catalog";
import type { VideoPending } from "@/modules/team";
import { VideoPicker } from "../../shared/video-picker";
import type { FieldsProps } from "./element-fields";
import { PRODUCT_COUNTS, readVideo, videoAddress } from "./element-rules";
import { useCategories, useDiscounts, useProductSearch } from "./use-choices";

/** What each live block of a page shows, chosen from the store's own products, categories and discounts. UI only. */

const NEWEST = "__newest__";
const SHOWN_PRODUCTS = 8;

/** The choices could not be read, with the way to try again. */
export function ChoicesFailed({ retry }: { retry: () => void }) {
  const { t } = useT();
  return (
    <Alert variant="destructive">
      <AlertDescription className="flex flex-wrap items-center gap-3">
        <span>{t("pages.choices.failed")}</span>
        <Button type="button" variant="outline" size="sm" onClick={retry}>
          {t("common.retry")}
        </Button>
      </AlertDescription>
    </Alert>
  );
}

function ChoicesLoading() {
  const { t } = useT();
  return <Loader label={t("pages.choices.loading")} className="min-h-32" />;
}

/** One of the store's published products, found by its name. */
export function ProductField({ workspaceId, canvas, element, language }: FieldsProps) {
  const { t } = useT();
  const id = useId();
  const search = useProductSearch(workspaceId);
  const now = element.attributes["data-product"];
  return (
    <div className="space-y-3">
      <Field id={id} label={t("pages.product.find")}>
        <Input
          id={id}
          dir="auto"
          autoComplete="off"
          value={search.typed}
          onChange={(event) => search.setTyped(event.target.value)}
        />
      </Field>
      {search.list.isError ? (
        <ChoicesFailed retry={() => void search.list.refetch()} />
      ) : search.list.isPending ? (
        <ChoicesLoading />
      ) : search.items.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {t(search.typed ? "pages.product.none" : "pages.product.empty")}
        </p>
      ) : (
        <ul className="space-y-1">
          {search.items.slice(0, SHOWN_PRODUCTS).map((item) => (
            <li key={item.id}>
              <Button
                type="button"
                variant={now === item.id ? "secondary" : "ghost"}
                aria-pressed={now === item.id}
                className="h-auto min-h-11 w-full justify-start px-2 py-1.5 text-start whitespace-normal"
                onClick={() => canvas.setAttribute("data-product", item.id)}
              >
                <span dir="auto">{localText(item.title, language)}</span>
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Which products a list shows (a category's, or the newest) and how many. */
export function ProductsFields({ workspaceId, canvas, element, language }: FieldsProps) {
  const { t } = useT();
  const id = useId();
  const categories = useCategories(workspaceId);
  if (categories.isError) return <ChoicesFailed retry={() => void categories.refetch()} />;
  if (categories.isPending) return <ChoicesLoading />;
  const count = element.attributes["data-count"] ?? "4";
  // A number the Web designer chose stays offered, so the control shows what is there.
  const counts = [...new Set([...PRODUCT_COUNTS, Number(count)])].sort((a, b) => a - b);
  const hint = t("pages.products.which.hint");
  return (
    <>
      <Field id={`${id}-which`} label={t("pages.products.which")} hint={hint}>
        <Select
          value={element.attributes["data-category"] || NEWEST}
          onValueChange={(next) =>
            canvas.setAttribute("data-category", next === NEWEST ? null : next)
          }
        >
          <SelectTrigger {...fieldAria(`${id}-which`, { hint })} className="w-full">
            <SelectValue placeholder={t("pages.block.gone")} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={NEWEST}>{t("pages.products.newest")}</SelectItem>
            {categories.data.map((category) => (
              <SelectItem key={category.id} value={category.id}>
                {localText(category.name, language)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      <Field id={`${id}-count`} label={t("pages.products.count")}>
        <Select value={count} onValueChange={(next) => canvas.setAttribute("data-count", next)}>
          <SelectTrigger id={`${id}-count`} className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {counts.map((one) => (
              <SelectItem key={one} value={String(one)}>
                {one}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
    </>
  );
}

/** One of the store's discounts: the page says it as it is on the day it is read. */
export function DiscountField({ workspaceId, canvas, element, language }: FieldsProps) {
  const { t } = useT();
  const id = useId();
  const discounts = useDiscounts(workspaceId);
  if (discounts.isError) return <ChoicesFailed retry={() => void discounts.refetch()} />;
  if (discounts.isPending) return <ChoicesLoading />;
  if (discounts.data.items.length === 0)
    return <p className="text-sm text-muted-foreground">{t("pages.discount.empty")}</p>;
  const hint = t("pages.discount.hint");
  return (
    <Field id={id} label={t("pages.discount.which")} hint={hint}>
      <Select
        value={element.attributes["data-discount"] ?? ""}
        onValueChange={(next) => canvas.setAttribute("data-discount", next)}
      >
        <SelectTrigger {...fieldAria(id, { hint })} className="w-full">
          <SelectValue placeholder={t("pages.block.choose")} />
        </SelectTrigger>
        <SelectContent>
          {discounts.data.items.map((discount) => (
            <SelectItem key={discount.id} value={discount.id}>
              {[localText(discount.name, language), discount.code].filter(Boolean).join(" · ") ||
                t("pages.block.discount")}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
}

/** Asking the Videographer for a video block's video, as the panel hands it to the picker. */
export interface VideoAskProps {
  onAskVideo?: () => void;
  videoPending?: VideoPending | null;
  videoAskClosed?: boolean;
}

/**
 * A video: one the team made for the workspace, chosen by its poster, or another host's by the
 * address a person copies from its page. One or the other: choosing either takes the other off.
 * `onAskVideo` opens asking the Videographer for this block's video (videos.md, "On the store"),
 * `videoPending` is what that ask is at while its video is not there yet, and `videoAskClosed`
 * says videos are switched off: all three go to the picker.
 */
export function VideoField({
  workspaceId,
  canvas,
  element,
  onAskVideo,
  videoPending,
  videoAskClosed,
}: Pick<FieldsProps, "workspaceId" | "canvas" | "element"> & VideoAskProps) {
  const { t } = useT();
  const id = useId();
  const file = element.attributes["data-file"] ?? null;
  const [address, setAddress] = useState(() =>
    videoAddress(element.attributes["data-host"], element.attributes["data-video"]),
  );
  const wrong = address.trim() !== "" && readVideo(address) === null;
  const hint = t("pages.video.hint");
  const ownHint = t("pages.video.own.note");
  return (
    <>
      <Field id={`${id}-own`} label={t("pages.video.own")} hint={ownHint}>
        <VideoPicker
          id={`${id}-own`}
          workspaceId={workspaceId}
          label={t("pages.block.video")}
          value={file}
          onAskVideo={onAskVideo}
          pending={videoPending}
          askClosed={videoAskClosed}
          onChange={(fileId) => {
            if (fileId) {
              // The block shows the file now: the address it had is not kept beside it.
              canvas.setAttribute("data-host", null);
              canvas.setAttribute("data-video", null);
              setAddress("");
            }
            canvas.setAttribute("data-file", fileId);
          }}
        />
      </Field>
      <Field
        id={id}
        label={t("pages.video.or")}
        hint={hint}
        error={wrong ? { message: "pages.video.invalid" } : undefined}
      >
        <Input
          {...fieldAria(id, { hint, error: wrong ? {} : undefined })}
          dir="ltr"
          inputMode="url"
          placeholder="https://"
          aria-label={t("pages.video.address")}
          value={address}
          onChange={(event) => {
            setAddress(event.target.value);
            const read = readVideo(event.target.value);
            if (!read) return;
            canvas.setAttribute("data-file", null);
            canvas.setAttributes({ "data-host": read.host, "data-video": read.video });
          }}
        />
      </Field>
    </>
  );
}
