/**
 * The dashboard's live connection (docs/features/realtime.md), as the signed-in user: their own
 * room and their workspaces'. The socket itself is the shared one in `@orvistra/api-client/realtime`.
 */
import { createRealtime } from "@orvistra/api-client/realtime";
import { API_URL } from "./api";
import { getRealtimeTicket } from "./realtime.service";

/** The API's events the dashboard listens for. */
const EVENTS = ["inbox.changed", "support.changed", "team-chat.changed"] as const;
export type RealtimeEventName = (typeof EVENTS)[number] | "ready";

export const { emitRealtime, useRealtimeEvent, useLiveConnection } = createRealtime({ url: API_URL, ticket: getRealtimeTicket, events: EVENTS });
