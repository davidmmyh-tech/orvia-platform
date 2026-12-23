/** The store's host's way to a ticket for the live connection (realtime.md), for this browser's chat only. */
import { cookies } from "next/headers";
import { CHAT_COOKIE, chatToken } from "@/lib/chat-rules";
import { forward } from "@/lib/forward";

/** A ticket for the chat's live connection, which the page opens to the API (docs/features/realtime.md). */
export async function POST(request: Request, { params }: { params: Promise<{ store: string }> }): Promise<Response> {
  const token = chatToken((await cookies()).get(CHAT_COOKIE)?.value);
  return forward(request, (await params).store, "/chat/ticket", null, null, null, token);
}
