import { api, unwrap } from "./api";

/** A ticket to open the live connection as staff (realtime.md): used once, within a minute. */
export async function getStaffRealtimeTicket(): Promise<string> {
  return unwrap(await api.POST("/v1/admin/realtime/ticket", {})).ticket;
}
