import type { Locale } from "@orvistra/i18n";
import { type ChosenPlan, chosenPlanSearch } from "./chosen-plan";

const WEBSITE_URL = import.meta.env.VITE_WEBSITE_URL ?? "http://localhost:3000";

/** The website's customise step with a choice in it, to change it before signing up. */
export function planHref(locale: Locale, chosen: ChosenPlan): string {
  const url = new URL(locale === "ar" ? "/ar/plan" : "/plan", WEBSITE_URL);
  for (const [name, value] of Object.entries(chosenPlanSearch(chosen))) url.searchParams.set(name, String(value));
  return url.toString();
}

/** The public website's home in the given language: English at the root, Arabic under /ar. */
export function websiteHref(locale: Locale): string {
  return new URL(locale === "ar" ? "/ar" : "/", WEBSITE_URL).toString();
}
