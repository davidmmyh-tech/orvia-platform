import type { Language, PageSection } from "@orvistra/templates";

import {
  BadgePercent,
  LayoutTemplate,
  type LucideIcon,
  MessageCircle,
  Package,
  Play,
  Plus,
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
}: {
  canvas: Canvas;
  sections: readonly PageSection[];
  language: Language;
}) {
  const { t, locale } = useT();
  const item = (key: string, label: string, Icon: LucideIcon, html: string) => (
    <li key={key}>
      <button
        type="button"
        className="group flex min-h-13 w-full items-center gap-3 rounded-lg px-3 py-1.5 text-start text-[15px] font-medium outline-none hover:bg-subtle focus-visible:ring-4 focus-visible:ring-focus"
        draggable
        onDragStart={(event) => canvas.dragStart(html, event.nativeEvent)}
        onDragEnd={() => canvas.dragEnd()}
        onClick={() => canvas.add(html)}
      >
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-subtle text-brand-text group-hover:bg-card">
          <Icon aria-hidden className="size-[18px]" />
        </span>
        <span className="min-w-0 flex-1">{label}</span>
        <Plus aria-hidden className="size-4 shrink-0 text-muted-foreground" />
      </button>
    </li>
  );
  return (
    <div className="space-y-7">
      <div className="space-y-2">
        <div>
          <h2 className="font-display text-base font-semibold">{t("pages.add.sections")}</h2>
          <p className="text-[13px] text-muted-foreground">{t("pages.add.sections.hint")}</p>
        </div>
        <ul className="-mx-3">
          {sections.map((section) =>
            item(section.key, section.label[locale], LayoutTemplate, section.html[language]),
          )}
        </ul>
      </div>
      <div className="space-y-2">
        <div>
          <h2 className="font-display text-base font-semibold">{t("pages.add.blocks")}</h2>
          <p className="text-[13px] text-muted-foreground">{t("pages.add.blocks.hint")}</p>
        </div>
        <ul className="-mx-3">
          {BLOCKS.map((name) => item(name, t(`pages.block.${name}`), ICON[name], blockHtml(name)))}
        </ul>
      </div>
    </div>
  );
}
