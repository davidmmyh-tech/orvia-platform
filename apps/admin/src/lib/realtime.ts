/**
 * The admin's live connection (docs/features/realtime.md), as staff who answer support: the support
 * inbox's room. The socket itself is the shared one in `@orvistra/api-client/realtime`.
 */
import { createRealtime } from "@orvistra/api-client/realtime";
import { API_URL } from "./api";
import { getStaffRealtimeTicket } from "./realtime.service";

/** The API's events the admin listens for. */
const EVENTS = ["support.changed"] as const;

export const { emitRealtime, useRealtimeEvent, useLiveConnection } = createRealtime({ url: API_URL, ticket: getStaffRealtimeTicket, events: EVENTS });
