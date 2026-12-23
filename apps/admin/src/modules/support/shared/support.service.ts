/** The admin's support calls (support-chat.md): the inbox, a conversation and what staff do to it, the hours and the numbers. */
import type { components } from "@orvistra/api-client";
import { api, API_URL, unwrap } from "@/lib/api";

type Schemas = components["schemas"];
export type SupportFilter = "unassigned" | "mine" | "waiting_on_merchant" | "closed";
export type SupportPage = Schemas["SupportPageDto"];
export type SupportSummary = Schemas["SupportSummaryDto"];
export type SupportConversation = Schemas["StaffSupportConversationDto"];
export type SupportLine = Schemas["StaffSupportLineDto"];
export type SupportStaff = Schemas["SupportStaffDto"];
export type SupportHours = Schemas["SupportHoursDto"];
export type SupportNumbers = Schemas["SupportNumbersDto"];

export async function listSupport(filter: SupportFilter, cursor: string | undefined, signal?: AbortSignal): Promise<SupportPage> {
  return unwrap(await api.GET("/v1/admin/support/conversations", { params: { query: { filter, cursor } }, signal }));
}

export async function getSupportConversation(conversationId: string, signal?: AbortSignal): Promise<SupportConversation> {
  return unwrap(await api.GET("/v1/admin/support/conversations/{conversationId}", { params: { path: { conversationId } }, signal }));
}

export async function listAnswering(signal?: AbortSignal): Promise<SupportStaff[]> {
  return unwrap(await api.GET("/v1/admin/support/staff", { signal }));
}

export async function takeSupport(conversationId: string): Promise<SupportConversation> {
  return unwrap(await api.POST("/v1/admin/support/conversations/{conversationId}/take", { params: { path: { conversationId } } }));
}

export async function assignSupport(conversationId: string, staffId: string): Promise<SupportConversation> {
  return unwrap(await api.POST("/v1/admin/support/conversations/{conversationId}/assign", { params: { path: { conversationId } }, body: { staffId } }));
}

export async function closeSupport(conversationId: string): Promise<SupportConversation> {
  return unwrap(await api.POST("/v1/admin/support/conversations/{conversationId}/close", { params: { path: { conversationId } } }));
}

/** A reply, or a note for staff only: words, a picture or both. */
export async function writeSupport(conversationId: string, line: { body: string; picture: File | null; internal: boolean }): Promise<SupportConversation> {
  return unwrap(
    await api.POST("/v1/admin/support/conversations/{conversationId}/lines", {
      params: { path: { conversationId } },
      body: { body: line.body, internal: line.internal },
      bodySerializer: () => {
        const form = new FormData();
        if (line.body.trim()) form.append("body", line.body.trim());
        if (line.internal) form.append("internal", "true");
        // The picture last: the API reads the fields before the bytes.
        if (line.picture) form.append("file", line.picture);
        return form;
      },
    }),
  );
}

export async function getSupportHours(signal?: AbortSignal): Promise<SupportHours> {
  return unwrap(await api.GET("/v1/admin/support/hours", { signal }));
}

export async function saveSupportHours(hours: SupportHours["hours"]): Promise<SupportHours> {
  return unwrap(await api.PUT("/v1/admin/support/hours", { body: { hours } }));
}

export async function getSupportNumbers(signal?: AbortSignal): Promise<SupportNumbers> {
  return unwrap(await api.GET("/v1/admin/support/summary", { signal }));
}

/** A picture of a conversation, read with the staff session cookie. */
export function supportPictureUrl(fileId: string, thumbnail = true): string {
  return `${API_URL}/v1/admin/support/pictures/${fileId}${thumbnail ? "?variant=thumbnail" : ""}`;
}
