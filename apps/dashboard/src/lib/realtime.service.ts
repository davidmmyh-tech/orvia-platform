import { api, unwrap } from "./api";

/** A ticket to open the live connection (realtime.md): used once, within a minute. */
export async function getRealtimeTicket(): Promise<string> {
  return unwrap(await api.POST("/v1/me/realtime-ticket", {})).ticket;
}
