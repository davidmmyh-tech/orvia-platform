import type { Language } from "@orvistra/templates";
import { useInfiniteQuery, useQueries, useQuery } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useState } from "react";
import { fileUrl } from "@/lib/files/files.service";
import { useT } from "@/lib/i18n";
import {
  categoriesQuery,
  discountsQuery,
  localText,
  productQuery,
  productsQuery,
} from "@/modules/catalog";
import type { StandIn } from "./canvas";
import { isBlockEmpty, isBlockName } from "./element-rules";

/** What a page's live blocks can show: the store's products, categories and discounts. No markup. */

const SEARCH_DELAY_MS = 300;

/** Published products by their name, as it is typed. */
export function useProductSearch(workspaceId: string) {
  const [typed, setTyped] = useState("");
  const [q, setQ] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setQ(typed.trim()), SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [typed]);
  const list = useInfiniteQuery({
    ...productsQuery(workspaceId, { filter: "published", q }),
    placeholderData: (previous) => previous,
  });
  return { typed, setTyped, list, items: list.data?.pages.flatMap((page) => page.items) ?? [] };
}

export const useCategories = (workspaceId: string) => useQuery(categoriesQuery(workspaceId));
export const useDiscounts = (workspaceId: string) => useQuery(discountsQuery(workspaceId));

/** What each block of the page says in the canvas, in the page's language: the name of what it shows, or that it waits for a choice. */
export function useStandIns(workspaceId: string, html: string, language: Language) {
  const { t } = useT();
  const productIds = useMemo(
    () => [
      ...new Set([...html.matchAll(/data-product="([0-9a-f-]{36})"/g)].map((match) => match[1]!)),
    ],
    [html],
  );
  const products = useQueries({
    queries: productIds.map((id) => productQuery(workspaceId, id)),
    combine: useCallback(
      (
        all: Array<{
          data?: {
            id: string;
            title: { en: string; ar: string };
            pictures?: Array<{ fileId: string | null }>;
          };
          isError: boolean;
        }>,
      ) => all.map(({ data, isError }) => ({ data, isError })),
      [],
    ),
  });
  const categories = useCategories(workspaceId).data;
  const discounts = useDiscounts(workspaceId).data;
  return useCallback(
    (attributes: Readonly<Record<string, string>>): StandIn => {
      const kind = attributes["data-block"];
      if (!isBlockName(kind)) return { title: "", note: "" };
      const title = t(`pages.block.${kind}`);
      if (isBlockEmpty(attributes)) return { title, note: t("pages.block.choose") };
      if (kind === "product" || kind === "buy") {
        const at = productIds.indexOf(attributes["data-product"]!);
        const found = products[at];
        const picture = kind === "product" ? found?.data?.pictures?.[0]?.fileId : null;
        return {
          title: found?.data ? localText(found.data.title, language) : title,
          note: t(found?.isError ? "pages.block.gone" : `pages.block.${kind}.note`),
          picture: picture ? fileUrl(workspaceId, { id: picture, hasThumbnail: true }) : null,
        };
      }
      if (kind === "products") {
        const id = attributes["data-category"];
        const category = categories?.find((item) => item.id === id);
        return {
          title: !id
            ? t("pages.products.newest")
            : category
              ? localText(category.name, language)
              : title,
          note: t(id && categories && !category ? "pages.block.gone" : "pages.block.products.note"),
          cards: Number(attributes["data-count"] ?? 4),
        };
      }
      if (kind === "discount") {
        const discount = discounts?.items.find((item) => item.id === attributes["data-discount"]);
        return {
          title: discount ? localText(discount.name, language) || (discount.code ?? title) : title,
          note: t(discounts && !discount ? "pages.block.gone" : "pages.block.discount.note"),
        };
      }
      // One of the workspace's own videos: its poster stands in for it.
      if (kind === "video" && attributes["data-file"])
        return {
          title: t("pages.video.block.own"),
          note: t("pages.block.video.note"),
          picture: fileUrl(workspaceId, { id: attributes["data-file"], hasThumbnail: true }),
        };
      return { title, note: t(`pages.block.${kind}.note`) };
    },
    [t, workspaceId, language, productIds, products, categories, discounts],
  );
}
