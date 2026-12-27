import { Button } from "@orvistra/ui/ui/button";
import { ArrowDown, ArrowUp, Bold, ChevronLeft, Copy, Italic, Link2, Trash2 } from "lucide-react";
import { type ReactNode, useId } from "react";
import { useT } from "@/lib/i18n";
import {
  DiscountField,
  ProductField,
  ProductsFields,
  type VideoAskProps,
  VideoField,
} from "./block-fields";
import { chosen, type Control, controlsFor, type ElementInfo, isBlockName } from "./element-rules";
import { type FieldsProps, LinkFields, PictureFields } from "./element-fields";

/** The chosen element's few choices, and what can be done with it. Each applies at once and can be undone. UI only. */
export function ElementPanel({
  typing,
  onAskPicture,
  onAskVideo,
  videoPending,
  videoAskClosed,
  ...fields
}: FieldsProps &
  VideoAskProps & {
    /** Words are being typed in the canvas: bold, italic and a link are offered. */ typing: boolean;
    onAskPicture: () => void;
  }) {
  const { t } = useT();
  const { canvas, element } = fields;
  const block = element.attributes["data-block"];
  const name = t(
    element.kind !== "block"
      ? `pages.element.${element.kind}`
      : isBlockName(block)
        ? `pages.block.${block}`
        : "pages.element.box",
  );
  const tool = (label: string, icon: ReactNode, onClick: () => void, disabled = false) => (
    <Button
      type="button"
      variant="ghost"
      size="icon-sm"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
    >
      {icon}
    </Button>
  );
  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="-ms-2.5"
          onClick={() => canvas.unselect()}
        >
          <ChevronLeft aria-hidden className="rtl:rotate-180" />
          {t("pages.panel.back")}
        </Button>
        <div className="flex items-center gap-0.5">
          <h2 className="min-w-0 flex-1 font-display text-xl font-semibold">{name}</h2>
          {tool(
            t("pages.tool.earlier"),
            <ArrowUp aria-hidden />,
            () => canvas.move(-1),
            !element.canMoveUp,
          )}
          {tool(
            t("pages.tool.later"),
            <ArrowDown aria-hidden />,
            () => canvas.move(1),
            !element.canMoveDown,
          )}
          {tool(t("pages.tool.copy"), <Copy aria-hidden />, () => canvas.copy())}
          {tool(t("pages.tool.remove"), <Trash2 aria-hidden />, () => canvas.remove())}
        </div>
      </div>

      {(element.kind === "text" || element.kind === "heading") && (
        <div className="space-y-2">
          <p className="text-[13px] text-muted-foreground">{t("pages.text.hint")}</p>
          {/* Pressed without taking the typing away from the canvas. */}
          <div
            role="group"
            aria-label={t("pages.text.tools")}
            className="flex gap-1"
            onMouseDown={(event) => event.preventDefault()}
          >
            {tool(t("pages.text.bold"), <Bold aria-hidden />, () => canvas.text("bold"), !typing)}
            {tool(
              t("pages.text.italic"),
              <Italic aria-hidden />,
              () => canvas.text("italic"),
              !typing,
            )}
            {tool(t("pages.text.link"), <Link2 aria-hidden />, () => canvas.text("link"), !typing)}
          </div>
        </div>
      )}

      {(element.kind === "button" || element.kind === "link") && <LinkFields {...fields} />}
      {element.kind === "picture" && <PictureFields {...fields} onAskPicture={onAskPicture} />}
      {(block === "product" || block === "buy") && <ProductField {...fields} />}
      {block === "products" && <ProductsFields {...fields} />}
      {block === "discount" && <DiscountField {...fields} />}
      {block === "video" && (
        // Read again when its file changes from outside (a video approved for it): the address it had is gone with it.
        <VideoField
          key={element.attributes["data-file"] ?? ""}
          {...fields}
          onAskVideo={onAskVideo}
          videoPending={videoPending}
          videoAskClosed={videoAskClosed}
        />
      )}
      {block === "chat" && (
        <p className="text-sm text-muted-foreground">{t("pages.block.chat.note")}</p>
      )}

      {controlsFor(element.kind).map((control) => (
        <ChoiceRow key={control.key} control={control} {...fields} />
      ))}

      {element.hasParent && (
        <Button type="button" variant="outline" size="sm" onClick={() => canvas.up()}>
          {t("pages.panel.around")}
        </Button>
      )}
    </div>
  );
}

const CONTROL_LABEL = {
  level: "pages.control.level",
  align: "pages.control.align",
  size: "pages.control.size",
  color: "pages.control.color",
  ground: "pages.control.ground",
  space: "pages.control.space",
  width: "pages.control.width",
  look: "pages.control.look",
} as const satisfies Record<Control["key"], string>;
/** One word for each answer, whichever question it is an answer to. */
const CHOICE_LABEL = {
  h1: "pages.choice.h1",
  h2: "pages.choice.h2",
  h3: "pages.choice.h3",
  start: "pages.choice.start",
  center: "pages.choice.center",
  end: "pages.choice.end",
  small: "pages.choice.small",
  medium: "pages.choice.medium",
  normal: "pages.choice.normal",
  large: "pages.choice.large",
  ink: "pages.choice.ink",
  main: "pages.choice.main",
  accent: "pages.choice.accent",
  plain: "pages.choice.plain",
  soft: "pages.choice.soft",
  strong: "pages.choice.strong",
  filled: "pages.choice.filled",
  line: "pages.choice.line",
} as const;

/** One question with two to four answers, side by side. */
function ChoiceRow({
  control,
  element,
  canvas,
}: {
  control: Control;
  element: ElementInfo;
  canvas: FieldsProps["canvas"];
}) {
  const { t } = useT();
  const id = useId();
  const now = chosen(control, element);
  const pick = (choice: Control["choices"][number]) => {
    if (control.key === "level") canvas.setTag(choice.value);
    else if ("style" in choice) canvas.setStyle(control.property!, choice.style);
    else
      canvas.setClass(
        control.choices.flatMap((one) =>
          "className" in one && one.className ? [one.className] : [],
        ),
        choice.className,
      );
  };
  return (
    <div className="space-y-2">
      <p id={id} className="text-sm font-medium">
        {t(CONTROL_LABEL[control.key])}
      </p>
      <div role="group" aria-labelledby={id} className="flex gap-1 rounded-xl bg-subtle p-1">
        {control.choices.map((choice) => (
          <button
            key={choice.value}
            type="button"
            aria-pressed={now === choice.value}
            onClick={() => pick(choice)}
            className="min-h-9 flex-1 rounded-lg px-2 text-[13px] font-medium text-muted-foreground outline-none focus-visible:outline-2 focus-visible:outline-primary aria-pressed:bg-card aria-pressed:text-foreground"
          >
            {t(CHOICE_LABEL[choice.value as keyof typeof CHOICE_LABEL])}
          </button>
        ))}
      </div>
    </div>
  );
}
