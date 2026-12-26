import { formatNumber, type Locale, type PricingText, t } from "@orvistra/content";
import type { PackageFact } from "@orvistra/content/billing";
import { formatFileSize } from "@orvistra/ui/lib/file-rules";

/** A plan's storage is counted in megabytes; it is shown as a size ("5 GB"). */
export const storageSize = (megabytes: number, locale: Locale): string => formatFileSize(megabytes * 1024 * 1024, locale);

/** One thing a package includes, in the pricing section's words (edited under Packages, Landing text). */
export function factLine(fact: PackageFact, pricing: PricingText, locale: Locale): string {
  const counted = (words: PricingText["title"], count: number) => t(words, locale).replace("{count}", formatNumber(count, locale));
  const limited = (words: PricingText["limits"]["users"], max: number | null) => (max === null ? t(words.unlimited, locale) : counted(words.limited, max));
  switch (fact.kind) {
    case "marketing":
      return t(pricing.includes.marketing, locale);
    case "websites":
      return counted(pricing.includes.website, fact.count);
    case "ownDomain":
      return t(pricing.includes.ownDomain, locale);
    case "customDesigns":
      return counted(pricing.includes.customDesigns, fact.count);
    case "users":
      return limited(pricing.limits.users, fact.max);
    case "workspaces":
      return limited(pricing.limits.workspaces, fact.max);
    case "aiCredits":
      return limited(pricing.limits.credits, fact.max);
    case "rollover":
      return counted(pricing.limits.rollover, fact.cap);
    case "storageMb":
      return fact.max === null ? t(pricing.storage.unlimited, locale) : t(pricing.storage.limited, locale).replace("{size}", storageSize(fact.max, locale));
  }
}
