/** Log event names for a store's custom pages (backend-logging skill). Ids and counts only, never what a page says. */
export const PagesEvent = {
  created: "page.created",
  saved: "page.saved",
  drafted: "page.drafted",
  /** A draft was refused whole by the cleaner. */
  refused: "page.refused",
  published: "page.published",
  unpublished: "page.unpublished",
  deleted: "page.deleted",
  /** The Web designer: asked, written, no page, lost by its worker, and its page taken back. */
  asked: "page.run_asked",
  written: "page.run_done",
  runFailed: "page.run_failed",
  runLost: "page.run_lost",
  undone: "page.run_undone",
} as const;
