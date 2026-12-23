/** The store's host's way to say a line in this browser's chat (sites/messages.md), words, a picture or both, with the chat's cookie. */
import { cookies } from "next/headers";
import { CHAT_COOKIE, chatToken } from "@/lib/chat-rules";
import { forward } from "@/lib/forward";

/** A later line in the shopper's chat: words, a picture or both (docs/features/sites/messages.md). */
export async function POST(request: Request, { params }: { params: Promise<{ store: string }> }): Promise<Response> {
  const token = chatToken((await cookies()).get(CHAT_COOKIE)?.value);
  return forward(request, (await params).store, "/chat/lines", null, null, null, token);
}
