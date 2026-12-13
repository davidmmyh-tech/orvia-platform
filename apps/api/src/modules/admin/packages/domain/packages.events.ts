/** Log event names (backend-logging skill). Ids and versions only. */
export const PackagesEvent = {
  created: "packages.created",
  saved: "packages.saved",
  cardSaved: "packages.card_saved",
  versionCreated: "packages.version_created",
  statusChanged: "packages.status_changed",
  deleted: "packages.deleted",
  reordered: "packages.reordered",
  vatNotesSaved: "packages.vat_notes_saved",
  pricingTextSaved: "packages.pricing_text_saved",
  trialSettingSaved: "packages.trial_setting_saved",
  addOnPricesSaved: "packages.add_on_prices_saved",
  landingRefreshQueued: "packages.landing_refresh_queued",
} as const;
