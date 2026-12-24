/** Log event names for the workspace brief (backend-logging skill). Ids, the section and counts only: brief text is never logged. */
export const BriefEvent = {
  sectionSaved: "brief.section_saved",
  productSaved: "brief.product_saved",
  productRemoved: "brief.product_removed",
  drafted: "brief.drafted",
  filled: "brief.filled",
  draftFailed: "brief.draft_failed",
} as const;
