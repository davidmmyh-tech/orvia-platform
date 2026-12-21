import { customPageView } from "../../kit/page-blocks.tsx";
import type { ViewProps } from "../../kit/view-types.ts";
import { ESSENTIAL_PAGE_CSS } from "../custom-page.ts";
import type { EssentialSettings } from "../schema.ts";
import { ProductCard, ProductGrid } from "./catalog.tsx";

/** A custom page in Essential's look: its live blocks are the store's own cards and buttons. */
export function Custom(props: ViewProps<EssentialSettings>) {
  const { facts, text } = props;
  return customPageView(props, ESSENTIAL_PAGE_CSS, {
    Card: ({ card }) => <ProductCard card={card} name={facts.name} text={text} />,
    Grid: ({ items }) => <ProductGrid items={items} name={facts.name} text={text} />,
  });
}
