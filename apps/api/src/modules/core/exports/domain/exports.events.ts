/** Log event names for account exports (backend-logging skill). Ids, counts and sizes only. */
export const ExportsEvent = {
  requested: "exports.requested",
  built: "exports.built",
  retrying: "exports.retrying",
  failed: "exports.failed",
  downloaded: "exports.downloaded",
} as const;
