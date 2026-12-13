import { keep, moduleRules, withParent } from "../../../infra/retention/retention-rule";

const HISTORY = "It is configuration, not customer data: subscriptions and payments refer to the package version they were sold under, so it must stay readable.";

/** Packages, prices and the settings sold with them: configuration, with no personal data. */
export const packagesRules = moduleRules("packages", [
  keep({ id: "packages.packages", model: "Package", personalData: false, description: "Packages are kept, archived ones included.", reason: HISTORY, reviewBy: "2027-12-01" }),
  withParent({ id: "packages.versions", model: "PackageVersion", parent: "Package", personalData: false, description: "A package's versions stay as long as the package." }),
  withParent({ id: "packages.prices", model: "PackagePrice", parent: "PackageVersion", personalData: false, description: "A version's prices stay as long as the version." }),
  keep({ id: "packages.vat_notes", model: "VatNote", personalData: false, description: "The VAT note per region: one current row each.", reason: "A setting with one current row per region, shown on the pricing page. There is nothing to age out.", reviewBy: "2027-12-01" }),
  keep({ id: "packages.pricing_text", model: "PricingText", personalData: false, description: "The pricing page's text: one current row.", reason: "A setting with a single current row, shown on the pricing page. There is nothing to age out.", reviewBy: "2027-12-01" }),
  keep({ id: "packages.trial_setting", model: "TrialSetting", personalData: false, description: "The trial's settings: one current row.", reason: "A setting with a single current row; each account's trial copies what it was given. There is nothing to age out.", reviewBy: "2027-12-01" }),
  keep({ id: "packages.add_on_setting", model: "AddOnSetting", personalData: false, description: "Add-on prices: one current row.", reason: "A setting with a single current row; each payment keeps the price it was charged. There is nothing to age out.", reviewBy: "2027-12-01" }),
]);
