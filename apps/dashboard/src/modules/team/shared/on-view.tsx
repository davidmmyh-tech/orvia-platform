import { useT } from "@/lib/i18n";
import { chosenItems, type LeftOff, type OnChoice, type OnItem, type OnLanguage, type PictureOn, type VideoEnd } from "./brief";
import { usePutOnOptions } from "./use-put-on-options";

/**
 * What is put on a picture or a video, read only (ai-media.md, What goes on): what was decided, on
 * a plan's line, a chat's card and a draft in review; and what was left off a draft, with why.
 */

/**
 * What was decided to go on a piece, read only (ai-media.md, What goes on): each item by name, and
 * beside it the value it would carry now where the API says one (a product's name and price, a
 * discount's offer, the address, the number, the free line as written). While that is not known
 * (still read, or it could not be) the items stand by name alone: nothing is worked out here.
 */
function ChoiceView({ workspaceId, choice, allowed }: { workspaceId: string; choice: OnChoice; allowed?: readonly OnItem[] }) {
  const { t } = useT();
  const options = usePutOnOptions(workspaceId).data;
  const language: OnLanguage | null = choice.language ?? options?.languageDefault ?? null;
  const product = options?.products.find((each) => each.id === choice.productId);
  const discount = options?.discounts.find((each) => each.id === choice.discountId);
  const value = (item: OnItem): string | null => {
    if (item === "text") return choice.text ?? null;
    if (!options || !language) return null;
    if (item === "productName") return product ? product.name[language].trim() || product.name[language === "ar" ? "en" : "ar"].trim() : null;
    if (item === "price") return product?.price ? product.price.now[language] : null;
    if (item === "offer") return discount ? discount.offer[language] : null;
    if (item === "storeAddress") return options.storeAddress;
    if (item === "whatsapp") return options.whatsapp;
    if (item === "phone") return options.phone;
    if (item === "address") return options.address ? options.address[language] : null;
    return null;
  };
  return (
    <ul className="space-y-0.5">
      {chosenItems(choice, allowed).map((item) => {
        const shown = value(item);
        return (
          <li key={item}>
            {t(`team.on.item.${item}`)}
            {shown ? (
              <>
                {": "}
                <bdi dir={item === "storeAddress" || item === "whatsapp" || item === "phone" ? "ltr" : "auto"} className="text-muted-foreground">
                  {shown}
                </bdi>
              </>
            ) : null}
          </li>
        );
      })}
      {choice.language && <li className="text-muted-foreground">{t("team.on.view.language", { language: t(`team.sound.language.${choice.language}`) })}</li>}
    </ul>
  );
}

/** What goes on one decided picture: where, and what. Nothing when nothing was decided for it. */
export function PictureOnView({ workspaceId, on }: { workspaceId: string; on: PictureOn | null | undefined }) {
  const { t } = useT();
  if (!on || chosenItems(on).length === 0) return null;
  return (
    <div className="space-y-0.5">
      <p className="text-muted-foreground">{t(`team.on.view.picture.${on.place ?? "headline"}`)}</p>
      {(on.place ?? "headline") === "headline" && on.design && <p>{t("team.on.view.design", { design: t(`team.on.design.${on.design}`) })}</p>}
      <ChoiceView workspaceId={workspaceId} choice={on} />
    </div>
  );
}

/** What goes on a video: its logo, and its end card with what it holds. */
export function VideoOnView({ workspaceId, on }: { workspaceId: string; on: { logo: boolean; end: VideoEnd } }) {
  const { t } = useT();
  const card = on.end.on && chosenItems(on.end).length > 0;
  return (
    <div className="space-y-1 text-[13px]">
      <p>
        <span className="text-muted-foreground">{t("team.on.view")}</span> {[on.logo ? t("team.on.view.logo") : t("team.on.view.logo.off"), card ? t("team.on.view.end") : t("team.on.view.end.off")].join(" · ")}
      </p>
      {card && <ChoiceView workspaceId={workspaceId} choice={on.end} />}
    </div>
  );
}

/**
 * What was chosen to go on a draft and is not on it, each with why (plan-and-tasks.md, Reviewing a
 * draft): a value the business does not have is left off and said, never made up. Nothing when
 * everything chosen is on it.
 */
export function LeftOffNote({ leftOff, several = false }: { leftOff: readonly LeftOff[] | undefined; /** The draft is a set of pictures: each line says which one. */ several?: boolean }) {
  const { t } = useT();
  if (!leftOff || leftOff.length === 0) return null;
  return (
    <div role="status" className="space-y-1 rounded-lg bg-subtle px-3 py-2 text-[13px]">
      <p className="font-semibold">{t("team.on.leftOff.title")}</p>
      <ul className="space-y-0.5">
        {leftOff.map((left, index) => (
          <li key={index}>
            {several && left.picture !== null && `${t("team.on.leftOff.picture", { n: String(left.picture) })} `}
            {t("team.on.leftOff.line", { item: t(`team.on.item.${left.item}`), why: t(`team.on.why.${left.why}`) })}
          </li>
        ))}
      </ul>
    </div>
  );
}
