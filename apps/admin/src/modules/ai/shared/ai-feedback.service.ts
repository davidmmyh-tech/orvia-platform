/**
 * API calls for staff's feedback pages (output-feedback.md). Hooks and queries call these, never `api`
 * directly.
 */
import type { components } from "@orvistra/api-client";
import { queryOptions } from "@tanstack/react-query";
import { api, unwrap } from "@/lib/api";

type Schemas = components["schemas"];
export type FeedbackItem = Schemas["AiFeedbackItemDto"];
export type FeedbackPage = Schemas["AiFeedbackPageDto"];
export type FeedbackDetail = Schemas["AiFeedbackDetailDto"];
export type FeedbackNumbers = Schemas["AiFeedbackNumbersDto"];
export type FeedbackRating = Schemas["FeedbackRating"];
export type FeedbackReason = Schemas["FeedbackReason"];
export type FeedbackStatus = Schemas["FeedbackStatus"];
export type OutputKind = Schemas["OutputKind"];

/** The list's filters, as the address keeps them. Days are `YYYY-MM-DD` (UTC). */
export interface FeedbackFilter {
  rating?: FeedbackRating;
  reportReason?: FeedbackReason;
  status?: FeedbackStatus;
  kind?: OutputKind;
  model?: string;
  action?: string;
  workspaceId?: string;
  from?: string;
  to?: string;
  page?: number;
}

export async function listFeedback(filter: FeedbackFilter, signal?: AbortSignal): Promise<FeedbackPage> {
  return unwrap(await api.GET("/v1/admin/ai-feedback", { params: { query: filter }, signal }));
}

export async function getFeedbackNumbers(from: string | undefined, to: string | undefined, signal?: AbortSignal): Promise<FeedbackNumbers> {
  return unwrap(await api.GET("/v1/admin/ai-feedback/numbers", { params: { query: { from, to } }, signal }));
}

export async function getFeedback(feedbackId: string, signal?: AbortSignal): Promise<FeedbackDetail> {
  return unwrap(await api.GET("/v1/admin/ai-feedback/{feedbackId}", { params: { path: { feedbackId } }, signal }));
}

/** What the person asked. Every call is recorded in the audit log. */
export async function viewFeedbackRequest(feedbackId: string): Promise<string | null> {
  return unwrap(await api.POST("/v1/admin/ai-feedback/{feedbackId}/request-view", { params: { path: { feedbackId } } })).request;
}

export async function reviewFeedback(feedbackId: string, staffNote: string | null): Promise<FeedbackDetail> {
  return unwrap(await api.POST("/v1/admin/ai-feedback/{feedbackId}/review", { params: { path: { feedbackId } }, body: { staffNote } }));
}

export async function deleteFeedback(feedbackId: string): Promise<void> {
  unwrap(await api.DELETE("/v1/admin/ai-feedback/{feedbackId}", { params: { path: { feedbackId } } }));
}

const ROOT = ["ai-feedback"] as const;
export const feedbackKey = ROOT;

export const feedbackListQuery = (filter: FeedbackFilter) =>
  queryOptions({ queryKey: [...ROOT, "list", filter], queryFn: ({ signal }) => listFeedback(filter, signal) });

export const feedbackNumbersQuery = (from: string | undefined, to: string | undefined) =>
  queryOptions({ queryKey: [...ROOT, "numbers", from ?? null, to ?? null], queryFn: ({ signal }) => getFeedbackNumbers(from, to, signal) });

export const feedbackItemQuery = (feedbackId: string) =>
  queryOptions({ queryKey: [...ROOT, "item", feedbackId], queryFn: ({ signal }) => getFeedback(feedbackId, signal) });
