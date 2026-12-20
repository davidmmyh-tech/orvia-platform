/**
 * The time zone a store's days and times are told in: its country's (commerce/sales.md). UTC where
 * the country has none listed. One list, for the API's sales and the store's order page.
 */
const ZONES: Record<string, string> = {
  EG: "Africa/Cairo", SA: "Asia/Riyadh", AE: "Asia/Dubai", KW: "Asia/Kuwait", QA: "Asia/Qatar", BH: "Asia/Bahrain", OM: "Asia/Muscat", JO: "Asia/Amman", LB: "Asia/Beirut",
  IQ: "Asia/Baghdad", MA: "Africa/Casablanca", TN: "Africa/Tunis", DZ: "Africa/Algiers", LY: "Africa/Tripoli", SD: "Africa/Khartoum", GB: "Europe/London", DE: "Europe/Berlin", FR: "Europe/Paris", TR: "Europe/Istanbul",
};
export const storeTimeZone = (country: string | null): string => (country ? (ZONES[country] ?? "UTC") : "UTC");
