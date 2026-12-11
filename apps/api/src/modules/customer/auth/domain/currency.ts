import type { Currency } from "../../../../generated/prisma/enums";

/** Egypt pays in EGP, every other country in USD (customer-accounts/README.md, Data). */
export function currencyFor(billingCountry: string): Currency {
  return billingCountry.toUpperCase() === "EG" ? "EGP" : "USD";
}
