import { age, anonymise, expire, keep, moduleRules, withParent } from "@/infra/retention/retention-rule";

/** Stores (docs/features/sites/README.md). */
export const sitesRules = moduleRules("sites", [
  withParent({
    id: "sites.store",
    model: "Store",
    parent: "Workspace",
    personalData: false,
    description: "A workspace's store (its address, country, languages and when it was published) is deleted with the workspace.",
  }),
  withParent({
    id: "sites.template_settings",
    model: "StoreTemplateSettings",
    parent: "Store",
    personalData: false,
    description: "A store's settings for each template it has edited (its site's texts, pictures and look) are deleted with the store.",
  }),
  withParent({
    id: "sites.public_pictures",
    model: "StorePublicPicture",
    parent: "Store",
    personalData: false,
    description: "The record of a public store's picture copies (which sizes exist and where) is removed when the store stops showing the picture or stops being public, and with the store. The copies themselves are then removed from storage.",
  }),
  withParent({
    id: "sites.own_domains",
    model: "StoreDomain",
    parent: "Store",
    personalData: false,
    description: "A store's own domain (its hostname, its proof and where it stands) is deleted with the store, when it is let go, and 7 days after it was asked for when nobody proved it.",
  }),
  keep({
    id: "sites.own_domain_removals",
    model: "StoreDomainRemoval",
    personalData: false,
    description: "The queue of hostnames still to take off the service that routes them: a hostname each, nothing else.",
    reason: "A row lives until its hostname is removed, usually within a minute. One that cannot be removed stays for staff to see, since each costs money until it is gone.",
    reviewBy: "2027-12-21",
  }),
  age({
    id: "sites.site_fills",
    model: "StoreSiteFill",
    personalData: true,
    field: "createdAt",
    days: 90,
    description: "A run of the fill action (who asked, their note, how it ended and the credits it took; what was written only while it is a proposal waiting for its answer) is deleted 90 days after it, and with the store. The person is cleared from it when they are deleted.",
  }),
  expire({ id: "sites.slug_holds", model: "StoreSlugHold", personalData: false, field: "heldUntil", description: "An address a store gave up is held for its account for 90 days, then the record is removed and anyone may take it." }),
  anonymise({
    id: "sites.report_contact",
    model: "StoreReport",
    personalData: true,
    fields: ["contactEmail"],
    trigger: { type: "age", field: "closedAt", days: 90 },
    description: "A visitor's report about a store: the address they left is cleared 90 days after staff close the report. The report itself stays while the store exists and is deleted with it.",
  }),
  keep({
    id: "sites.blocked_slugs",
    model: "BlockedSlug",
    personalData: false,
    reason: "An address staff took back for imitating a known name must stay out of reach, or the next store could take it.",
    reviewBy: "2027-12-19",
    description: "Addresses staff took back from a store are kept with no time limit.",
  }),
]);
