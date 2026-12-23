/**
 * A store's chat bubble, as rules (docs/features/sites/messages.md): its cookie, its addresses on
 * the store's host, what a refusal means to the shopper, and when the store is back. Pure.
 */
import { type ChatHours, nextOpening } from "@orvistra/templates";

/** The shopper's chat token, on the store's host only. */
export const CHAT_COOKIE = "orvistra_chat";
/** As long as the API finds a chat again after its last line (`CHAT_RESUME_HOURS`). */
export const CHAT_COOKIE_HOURS = 24;
const TOKEN = /^[A-Za-z0-9_-]{43}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const CHAT_API = "/api/chat";
export const CHAT_LINES_API = "/api/chat/lines";
export const CHAT_CONTACT_API = "/api/chat/contact";
export const CHAT_TICKET_API = "/api/chat/ticket";
export const CHAT_PICTURES_PREFIX = "/api/chat/pictures/";
/** Without a live connection the open chat asks for new lines this often. */
export const CHAT_POLL_MS = 3000;
/** As the API takes (`MAX_UPLOAD_BYTES`): a bigger picture is refused before it is sent. */
export const CHAT_PICTURE_MAX_BYTES = 10 * 1024 * 1024;
export const CHAT_PICTURE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export const CHAT_LINE_MAX = 1000;

export const chatToken = (value: string | undefined | null): string | null => (value && TOKEN.test(value) ? value : null);

export function chatCookie(token: string, secure: boolean): string {
  return [`${CHAT_COOKIE}=${token}`, "Path=/", `Max-Age=${String(CHAT_COOKIE_HOURS * 60 * 60)}`, "HttpOnly", "SameSite=Lax", ...(secure ? ["Secure"] : [])].join("; ");
}

/** The picture a chat's picture address names, or null. */
export function chatPictureOf(pathname: string): string | null {
  if (!pathname.startsWith(CHAT_PICTURES_PREFIX)) return null;
  const id = pathname.slice(CHAT_PICTURES_PREFIX.length);
  return UUID.test(id) ? id : null;
}

export const chatPictureAddress = (fileId: string, thumbnail = false) => `${CHAT_PICTURES_PREFIX}${fileId}${thumbnail ? "?variant=thumbnail" : ""}`;

/** What went wrong, as the bubble says it. */
export type ChatProblem = "failed" | "tooMany" | "pictureTooLarge" | "pictureUnsupported" | "gone" | "away" | "off";

export function chatProblemOf(status: number, errorCode: string | undefined): ChatProblem {
  if (status === 429) return "tooMany";
  if (errorCode === "file_too_large" || status === 413) return "pictureTooLarge";
  if (errorCode === "file_type_unsupported") return "pictureUnsupported";
  if (errorCode === "store_chat_not_found") return "gone";
  if (errorCode === "store_chat_away") return "away";
  if (errorCode === "store_messages_closed") return "off";
  return "failed";
}

/** A picture the shopper chose, checked before it is sent: null when it is fine. */
export function pictureProblem(file: { size: number; type: string }): ChatProblem | null {
  if (!(CHAT_PICTURE_TYPES as readonly string[]).includes(file.type)) return "pictureUnsupported";
  return file.size > CHAT_PICTURE_MAX_BYTES ? "pictureTooLarge" : null;
}

/**
 * When the store's chat opens again, as the bubble says it: the weekday's name in the page's
 * language and the time as the hours have it, in the store's time zone. Null: no day has hours.
 */
export function backAt(hours: ChatHours, now: Date, timeZone: string, language: "en" | "ar"): { day: string; time: string } | null {
  const next = nextOpening(hours, now, timeZone);
  if (!next) return null;
  // 2026-01-04 was a Sunday: its weekday plus the next one's index names that day.
  const day = new Intl.DateTimeFormat(language === "ar" ? "ar-EG" : "en-GB", { weekday: "long", timeZone: "UTC" }).format(new Date(Date.UTC(2026, 0, 4 + next.weekday)));
  return { day, time: next.from };
}
