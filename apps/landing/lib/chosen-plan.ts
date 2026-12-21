/**
 * A package card's button: the dashboard's sign-up carrying the package and the period on show
 * (`?plan=&period=`), so after the email link the owner lands on paying for it
 * (customer-accounts/sign-up-and-sign-in.md, A plan chosen first). A link on the page itself
 * (#start, with no dashboard address) is left as it is.
 */
export function withChosenPlan(href: string, packageKey: string, period: string): string {
  if (!/^https?:\/\//.test(href)) return href;
  const url = new URL(href);
  url.searchParams.set("plan", packageKey);
  url.searchParams.set("period", period);
  return url.toString();
}
