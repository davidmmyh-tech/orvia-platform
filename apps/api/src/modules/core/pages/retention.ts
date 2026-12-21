import { age, moduleRules, withParent } from "@/infra/retention/retention-rule";

/** A store's custom pages (docs/features/sites/custom-pages.md). */
export const pagesRules = moduleRules("pages", [
  withParent({
    id: "pages.store_page",
    model: "StorePage",
    parent: "Store",
    personalData: false,
    description: "A store's custom page (its draft and what visitors see) is deleted when the owner deletes it, and with the store. The person who made it is cleared from it when they are deleted.",
  }),
  age({
    id: "pages.page_runs",
    model: "StorePageRun",
    personalData: true,
    field: "createdAt",
    days: 90,
    description: "A run of the Web designer on a custom page (who asked, their note, how it ended, the credits it took and the draft it replaced) is deleted 90 days after it, and with the page. The person is cleared from it when they are deleted.",
  }),
]);
