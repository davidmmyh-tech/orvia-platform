/** Log event names for calls to outside services (backend-logging skill). */
export const ProviderEvent = {
  callSucceeded: "provider.call_succeeded",
  callRetrying: "provider.call_retrying",
  callRejected: "provider.call_rejected",
  callFailed: "provider.call_failed",
} as const;
