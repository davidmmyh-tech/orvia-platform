/** Log event names (backend-logging skill). Each change is also an audit event (`flag.changed`). */
export const FlagEvent = {
  changed: "flag.changed",
} as const;
