import { Loader } from "@orvistra/ui/app/loader";
import { Button } from "@orvistra/ui/ui/button";
import { Checkbox } from "@orvistra/ui/ui/checkbox";
import { Input } from "@orvistra/ui/ui/input";
import { RadioGroup, RadioGroupItem } from "@orvistra/ui/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@orvistra/ui/ui/select";
import { Switch } from "@orvistra/ui/ui/switch";
import { useId } from "react";
import { useT } from "@/lib/i18n";
import { ON_ITEMS, ON_LANGUAGES, ON_PLACES, ON_TEXT_MAX, POST_DESIGNS, type PostDesign, type OnChoice, type OnItem, type OnLanguage, type OnPlace, PICTURE_ON_ITEMS, type PictureOn, type PutOnOptions, type VideoEnd, type VideoOn, withItem } from "./brief";
import { usePutOnOptions } from "./use-put-on-options";

/**
 * Choosing what is put on a picture or a video (ai-media.md, What goes on): a closed list of items,
 * each shown with the value it would carry now as the API answers it; a picture's place, a video's
 * logo and end card. The same editors on a plan's line, a chat's card and in the video studio.
 */

const AUTO = "auto";
const radio = "flex cursor-pointer items-center gap-2 rounded-xl border bg-card px-3 py-2 text-[13px] transition-colors hover:bg-subtle has-[[data-state=checked]]:border-primary has-[[data-state=checked]]:bg-subtle";

/** A text of the store in the language a piece is drawn in, or in the other when it has none in that one: as the API draws it. */
const said = (text: { en: string; ar: string }, language: OnLanguage) => text[language].trim() || text[language === "ar" ? "en" : "ar"].trim();

interface ChoiceProps<T extends OnChoice> {
  workspaceId: string;
  value: T;
  onChange: (next: T) => void;
  /** The items this piece takes: all but the logo on a picture, all on a video's end card. */
  allowed: readonly OnItem[];
  disabled?: boolean;
}

/**
 * Choosing what is put on a piece (ai-media.md, What goes on): a closed list of items, each shown
 * with the value it would carry now, read from where it lives (`putOn_options`); the one thing a
 * person types is the free line. An item the business does not have cannot be chosen, and says
 * what is missing; one already chosen that is missing says it will be left off. Nothing here is
 * drawn by a model, and no value is typed. Controlled; reads only what can be put on.
 */
function ChoiceEditor<T extends OnChoice>({ workspaceId, value, onChange, allowed, disabled = false }: ChoiceProps<T>) {
  const { t, locale } = useT();
  const id = useId();
  const query = usePutOnOptions(workspaceId);
  if (query.isPending) return <Loader inline label={t("team.on.loading")} />;
  if (query.isError)
    return (
      <div role="alert" className="space-y-2 text-[13px]">
        <p className="font-semibold">{t("team.on.failed")}</p>
        <Button type="button" variant="outline" size="sm" onClick={() => void query.refetch()}>
          {t("team.retry")}
        </Button>
      </div>
    );
  const options: PutOnOptions = query.data;
  const language = value.language ?? options.languageDefault;
  const has = (item: OnItem) => value.items.includes(item);
  const product = options.products.find((each) => each.id === value.productId) ?? null;
  const discount = options.discounts.find((each) => each.id === value.discountId) ?? null;
  /** What the item would carry now; null when the business has none. */
  const shown: Record<OnItem, string | null> = {
    logo: options.logo ? t("team.on.value.logo") : null,
    productName: product ? said(product.name, language) : null,
    price: product?.price ? [product.price.from ? t("team.on.value.from") : "", product.price.now[language], product.price.was ? t("team.on.value.was", { price: product.price.was[language] }) : ""].filter(Boolean).join(" ") : null,
    offer: discount ? discount.offer[language] : null,
    text: (value.text ?? "").trim() || null,
    storeAddress: options.storeAddress,
    whatsapp: options.whatsapp,
    phone: options.phone,
    // Where the business is, in a line: only while it shows its address to shoppers.
    address: options.address ? options.address[language] : null,
  };
  /** Why an item cannot be chosen at all: there is nothing in the business to read it from. */
  const none = (item: OnItem): boolean => (item === "logo" ? !options.logo : item === "productName" || item === "price" ? options.products.length === 0 : item === "offer" ? options.discounts.length === 0 : item === "storeAddress" ? !options.storeAddress : item === "whatsapp" ? !options.whatsapp : item === "phone" ? !options.phone : item === "address" ? !options.address : false);
  /** Why an item has no value now, as the API would say it on a draft. */
  const why = (item: OnItem) =>
    item === "logo" ? "no_logo" : item === "storeAddress" ? "no_address" : item === "whatsapp" ? "no_number" : item === "phone" ? "no_phone" : item === "address" ? "no_place" : item === "offer" ? (options.discounts.length === 0 ? "no_discounts" : "discount_gone") : options.products.length === 0 ? "no_products" : product ? "no_price" : "product_gone";
  const toggle = (item: OnItem, on: boolean) => {
    let next = withItem(value, item, on);
    // A name or a price starts on the store's newest product, an offer on its newest discount: the person changes it below.
    if (on && (item === "productName" || item === "price") && !product) next = { ...next, productId: options.products[0]?.id ?? null };
    if (on && item === "offer" && !discount) next = { ...next, discountId: options.discounts[0]?.id ?? null };
    onChange(next);
  };

  return (
    <div className="space-y-3">
      <ul className="space-y-2">
        {allowed.map((item) => {
          const on = has(item);
          const missing = none(item);
          const leftOff = on && item !== "text" && shown[item] === null;
          return (
            <li key={item} className="flex items-start gap-2.5">
              <Checkbox id={`${id}-${item}`} checked={on} disabled={disabled || (missing && !on)} aria-describedby={`${id}-${item}-value`} onCheckedChange={(next) => toggle(item, next === true)} className="mt-0.5" />
              <div className="min-w-0 flex-1 space-y-1.5">
                <label htmlFor={`${id}-${item}`} className="text-sm font-medium">
                  {t(`team.on.item.${item}`)}
                </label>
                <p id={`${id}-${item}-value`} className="text-[13px] text-muted-foreground">
                  {leftOff || (missing && !on) ? (
                    <span className={leftOff ? "font-semibold text-foreground" : undefined}>{t(leftOff ? "team.on.leftOff.soon" : "team.on.cannot", { why: t(`team.on.why.${why(item)}`) })}</span>
                  ) : item === "text" ? (
                    t("team.on.item.text.hint", { max: String(options.textMax) })
                  ) : shown[item] !== null && (on || (item !== "productName" && item !== "price" && item !== "offer")) ? (
                    <bdi dir={item === "storeAddress" || item === "whatsapp" || item === "phone" ? "ltr" : "auto"}>{shown[item]}</bdi>
                  ) : (
                    t(`team.on.item.${item}.hint`)
                  )}
                </p>
                {item === "text" && on && <Input dir="auto" maxLength={options.textMax ?? ON_TEXT_MAX} disabled={disabled} aria-label={t("team.on.item.text")} placeholder={t("team.on.item.text.placeholder")} value={value.text ?? ""} onChange={(event) => onChange({ ...value, text: event.target.value })} />}
              </div>
            </li>
          );
        })}
      </ul>

      {(has("productName") || has("price")) && options.products.length > 0 && (
        <div className="space-y-1.5">
          <label htmlFor={`${id}-product`} className="text-[13px] font-medium">
            {t("team.on.product")}
          </label>
          <Select value={product?.id ?? ""} disabled={disabled} onValueChange={(productId) => onChange({ ...value, productId })}>
            <SelectTrigger id={`${id}-product`} className="w-full max-w-sm">
              <SelectValue placeholder={t("team.on.product.pick")} />
            </SelectTrigger>
            <SelectContent>
              {options.products.map((each) => (
                <SelectItem key={each.id} value={each.id}>
                  <bdi>{said(each.name, language)}</bdi>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}

      {has("offer") && options.discounts.length > 0 && (
        <div className="space-y-1.5">
          <label htmlFor={`${id}-discount`} className="text-[13px] font-medium">
            {t("team.on.discount")}
          </label>
          <Select value={discount?.id ?? ""} disabled={disabled} onValueChange={(discountId) => onChange({ ...value, discountId })}>
            <SelectTrigger id={`${id}-discount`} className="w-full max-w-sm">
              <SelectValue placeholder={t("team.on.discount.pick")} />
            </SelectTrigger>
            <SelectContent>
              {options.discounts.map((each) => (
                <SelectItem key={each.id} value={each.id}>
                  <bdi>{each.offer[language]}</bdi>
                  {each.state === "scheduled" && ` · ${t("team.on.discount.scheduled")}`}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}

      {value.items.length > 0 && (
        <div className="space-y-1.5">
          <p id={`${id}-language`} className="text-[13px] font-medium">
            {t("team.on.language")}
          </p>
          <RadioGroup dir={locale === "ar" ? "rtl" : "ltr"} aria-labelledby={`${id}-language`} value={value.language ?? AUTO} disabled={disabled} onValueChange={(next) => onChange({ ...value, language: next === AUTO ? null : (next as OnLanguage) })} className="flex flex-wrap gap-2">
            {([AUTO, ...ON_LANGUAGES] as const).map((each) => (
              <label key={each} htmlFor={`${id}-language-${each}`} className={radio}>
                <RadioGroupItem id={`${id}-language-${each}`} value={each} />
                {each === AUTO ? t("team.on.language.auto", { language: t(`team.sound.language.${options.languageDefault}`) }) : t(`team.sound.language.${each}`)}
              </label>
            ))}
          </RadioGroup>
        </div>
      )}
    </div>
  );
}

const NO_PICTURE_ON: PictureOn = { items: [], text: "", productId: null, discountId: null, language: null, place: "headline" };

/**
 * What goes on one picture of a Designer's task, and where: a headline written on it, a band
 * across the bottom or a card in the bottom corner. The logo is not a choice here: every campaign picture carries it already.
 * Controlled.
 */
export function PictureOnEditor({ workspaceId, value, onChange, disabled = false }: { workspaceId: string; value: PictureOn | null | undefined; onChange: (next: PictureOn) => void; disabled?: boolean }) {
  const { t, locale } = useT();
  const id = useId();
  const on = value ?? NO_PICTURE_ON;
  return (
    <fieldset className="space-y-2">
      <legend className="text-[13px] font-medium">{t("team.on.picture")}</legend>
      <p className="text-[13px] text-muted-foreground">{t("team.on.picture.hint")}</p>
      <ChoiceEditor workspaceId={workspaceId} value={on} onChange={onChange} allowed={PICTURE_ON_ITEMS} disabled={disabled} />
      {on.items.length > 0 && (
        <div className="space-y-1.5">
          <p id={`${id}-place`} className="text-[13px] font-medium">
            {t("team.on.place")}
          </p>
          <RadioGroup dir={locale === "ar" ? "rtl" : "ltr"} aria-labelledby={`${id}-place`} value={on.place ?? "headline"} disabled={disabled} onValueChange={(place) => onChange({ ...on, place: place as OnPlace })} className="flex flex-wrap gap-2">
            {ON_PLACES.map((place) => (
              <label key={place} htmlFor={`${id}-place-${place}`} className={radio}>
                <RadioGroupItem id={`${id}-place-${place}`} value={place} />
                {t(`team.on.place.${place}`)}
              </label>
            ))}
          </RadioGroup>
        </div>
      )}
      {/* A designed post's layout: the one picked, or the campaign's look's own. */}
      {on.items.length > 0 && (on.place ?? "headline") === "headline" && (
        <div className="space-y-1.5">
          <p id={`${id}-design`} className="text-[13px] font-medium">
            {t("team.on.design")}
          </p>
          <RadioGroup
            dir={locale === "ar" ? "rtl" : "ltr"}
            aria-labelledby={`${id}-design`}
            value={on.design ?? "auto"}
            disabled={disabled}
            onValueChange={(design) => {
              const rest = Object.fromEntries(Object.entries(on).filter(([key]) => key !== "design")) as PictureOn;
              onChange(design === "auto" ? rest : { ...rest, design: design as PostDesign });
            }}
            className="grid gap-2 sm:grid-cols-2"
          >
            {(["auto", ...POST_DESIGNS] as const).map((design) => (
              <label key={design} htmlFor={`${id}-design-${design}`} className={`${radio} items-start`}>
                <RadioGroupItem id={`${id}-design-${design}`} value={design} className="mt-0.5" />
                <span className="min-w-0">
                  <span className="block font-medium">{t(`team.on.design.${design}`)}</span>
                  <span className="block text-muted-foreground">{t(`team.on.design.${design}.about`)}</span>
                </span>
              </label>
            ))}
          </RadioGroup>
        </div>
      )}
    </fieldset>
  );
}

/**
 * What goes on a video (videos.md, What goes on a video): the logo in its corner for the whole of
 * it, on unless switched off; and an end card after the last scene, with what is chosen for it. A
 * video that loops has no end card, and this says so. Controlled.
 */
export function VideoOnEditor({ workspaceId, value, loop, onChange, disabled = false }: { workspaceId: string; value: { logo: boolean; end: VideoEnd }; loop: boolean; onChange: (next: VideoOn) => void; disabled?: boolean }) {
  const { t } = useT();
  const id = useId();
  const options = usePutOnOptions(workspaceId).data;
  const { logo, end } = value;
  return (
    <section className="space-y-3" aria-labelledby={`${id}-on`}>
      <h4 id={`${id}-on`} className="text-sm font-medium">
        {t("team.on.video")}
      </h4>

      <div className="flex items-start gap-3">
        <Switch id={`${id}-logo`} checked={logo} disabled={disabled} aria-describedby={`${id}-logo-hint`} onCheckedChange={(next) => onChange({ ...value, logo: next })} />
        <div className="min-w-0 flex-1 space-y-1.5">
          <label htmlFor={`${id}-logo`} className="text-sm font-medium">
            {t("team.on.video.logo")}
          </label>
          <p id={`${id}-logo-hint`} className="text-[13px] text-muted-foreground">
            {t("team.on.video.logo.hint")}
          </p>
          {logo && options && !options.logo && (
            <p role="status" className="text-[13px] font-semibold">
              {t("team.on.leftOff.soon", { why: t("team.on.why.no_logo") })}
            </p>
          )}
        </div>
      </div>

      <div className="flex items-start gap-3">
        <Switch id={`${id}-end`} checked={end.on && !loop} disabled={disabled || loop} aria-describedby={`${id}-end-hint`} onCheckedChange={(on) => onChange({ ...value, end: { ...end, on, ...(on && end.items.length === 0 ? { items: options?.logo ? ["logo"] : [] } : {}) } })} />
        <div className="min-w-0 flex-1 space-y-3">
          <div className="space-y-1.5">
            <label htmlFor={`${id}-end`} className="text-sm font-medium">
              {t("team.on.video.end")}
            </label>
            <p id={`${id}-end-hint`} className="text-[13px] text-muted-foreground">
              {loop ? t("team.on.video.end.loop") : options ? t("team.on.video.end.hint", { seconds: String(options.endSeconds) }) : t("team.on.video.end.hint.plain")}
            </p>
          </div>
          {end.on && !loop && <ChoiceEditor workspaceId={workspaceId} value={end} onChange={(next) => onChange({ ...value, end: next })} allowed={ON_ITEMS} disabled={disabled} />}
        </div>
      </div>
    </section>
  );
}
