import type { VisitPage } from "@orvistra/templates";
import { callApi } from "./storefront-api";

/**
 * Tells the API a person saw a public store's page (docs/features/commerce/sales.md). Called after
 * the page is on its way: a count that fails is lost, never the page.
 */
export async function countVisit(storeId: string, visit: { page: VisitPage; entry: boolean }, touch: string | null, shopperIp: string | null): Promise<void> {
  try {
    await callApi("/visits", { method: "POST", storeId, shopperIp, touch, body: JSON.stringify(visit), contentType: "application/json" });
  } catch {
    // An estimate: one lost count is not worth a retry or a log line per page.
  }
}
