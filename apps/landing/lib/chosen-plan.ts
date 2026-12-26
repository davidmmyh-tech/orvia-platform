import { type BillingPeriod, billingPeriods, MAX_CREDIT_BLOCKS, MAX_EXTRA_WORKSPACES } from "@orvistra/content/billing";

/** What a visitor chose: a package's card, then what they added on the plan page. Never a price: the API answers every amount. */
export type ChosenPlan = { packageKey: string; period: BillingPeriod; workspaces: number; websites: number; creditBlocks: number };

/**
 * The choice as an address carries it, `?plan=&period=&workspaces=&websites=&blocks=`: the plan
 * page, the dashboard's sign-up (its lib/chosen-plan.ts) and this app's quote all read it. What was not added is
 * left out.
 */
export function chosenPlanParams({ packageKey, period, workspaces, websites, creditBlocks }: ChosenPlan): URLSearchParams {
  const params = new URLSearchParams({ plan: packageKey, period });
  if (workspaces > 0) params.set("workspaces", String(workspaces));
  if (websites > 0) params.set("websites", String(websites));
  if (creditBlocks > 0) params.set("blocks", String(creditBlocks));
  return params;
}

/** A choice read back from an address, or null when any part of it could not have come from these pages. */
export function readChosenPlan(params: URLSearchParams): ChosenPlan | null {
  const packageKey = params.get("plan") ?? "";
  const period = billingPeriods.find((each) => each === params.get("period"));
  const count = (name: string, max: number) => {
    const text = params.get(name) ?? "0";
    return /^\d{1,3}$/.test(text) && Number(text) <= max ? Number(text) : null;
  };
  const workspaces = count("workspaces", MAX_EXTRA_WORKSPACES);
  const websites = count("websites", MAX_EXTRA_WORKSPACES);
  const creditBlocks = count("blocks", MAX_CREDIT_BLOCKS);
  if (!/^[a-z0-9-]{1,40}$/.test(packageKey) || !period || workspaces === null || websites === null || creditBlocks === null) return null;
  return { packageKey, period, workspaces, websites, creditBlocks };
}

/**
 * The dashboard's sign-up or sign-in carrying the choice, so after it the owner lands on paying for it (customer-accounts/sign-up-and-sign-in.md, A plan chosen
 * first). A link on the page itself (#start, with no dashboard address) is left as it is.
 */
export function withChosenPlan(href: string, chosen: ChosenPlan): string {
  if (!/^https?:\/\//.test(href)) return href;
  const url = new URL(href);
  for (const [name, value] of chosenPlanParams(chosen)) url.searchParams.set(name, value);
  return url.toString();
}
