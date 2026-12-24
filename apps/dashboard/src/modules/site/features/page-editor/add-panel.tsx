import type { Language, PageSection } from "@orvistra/templates";
import { Button } from "@orvistra/ui/ui/button";
import {
  BadgePercent,
  PenLine,
  LayoutTemplate,
  type LucideIcon,
  MessageCircle,
  Package,
  Play,
  ShoppingBag,
  ShoppingCart,
} from "lucide-react";
import { useT } from "@/lib/i18n";
import type { Canvas } from "./canvas";
import { blockHtml, type BlockName, BLOCKS } from "./element-rules";

const ICON: Record<BlockName, LucideIcon> = {
  product: Package,
  buy: ShoppingCart,
  products: ShoppingBag,
  discount: BadgePercent,
  chat: MessageCircle,
  video: Play,
};

/**
 * What can be added to the page: the template's ready sections, then the store's live things.
 * Pressing one adds it after what was last chosen; it can also be dragged to its place. UI only.
 */
export function AddPanel({
  canvas,
  sections,
  language,
  onAskDesigner,
}: {
  canvas: Canvas;
  sections: readonly PageSection[];
  language: Language;
  onAskDesigner: () => void;
}) {
  const { t, locale } = useT();
  const item = (key: string, label: string, Icon: LucideIcon, html: string) => (
    <li key={key}>
      <Button
        type="button"
        variant="outline"
        className="h-auto min-h-11 w-full justify-start gap-3 py-2.5 text-start whitespace-normal"
        draggable
        onDragStart={(event) => canvas.dragStart(html, event.nativeEvent)}
        onDragEnd={() => canvas.dragEnd()}
        onClick={() => canvas.add(html)}
      >
        <Icon aria-hidden className="text-muted-foreground" />
        {label}
      </Button>
    </li>
  );
  return (
    <div className="space-y-6">
      <Button type="button" variant="outline" className="w-full" onClick={onAskDesigner}>
        <PenLine aria-hidden />
        {t("pages.designer.open")}
      </Button>
      <div className="space-y-3">
        <div>
          <h2 className="font-display text-base font-semibold">{t("pages.add.sections")}</h2>
          <p className="text-[13px] text-muted-foreground">{t("pages.add.sections.hint")}</p>
        </div>
        <ul className="grid gap-2">
          {sections.map((section) =>
            item(section.key, section.label[locale], LayoutTemplate, section.html[language]),
          )}
        </ul>
      </div>
      <div className="space-y-3">
        <div>
          <h2 className="font-display text-base font-semibold">{t("pages.add.blocks")}</h2>
          <p className="text-[13px] text-muted-foreground">{t("pages.add.blocks.hint")}</p>
        </div>
        <ul className="grid gap-2">
          {BLOCKS.map((name) => item(name, t(`pages.block.${name}`), ICON[name], blockHtml(name)))}
        </ul>
      </div>
    </div>
  );
}
