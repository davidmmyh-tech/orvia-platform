/** The store's host's way to leave an email or a phone in this browser's chat when nobody answered (sites/messages.md). */
import { cookies } from "next/headers";
import { CHAT_COOKIE, chatToken } from "@/lib/chat-rules";
import { forward } from "@/lib/forward";

/** How to reach the shopper, asked when nobody answered (docs/features/sites/messages.md). */
export async function PUT(request: Request, { params }: { params: Promise<{ store: string }> }): Promise<Response> {
  const token = chatToken((await cookies()).get(CHAT_COOKIE)?.value);
  return forward(request, (await params).store, "/chat/contact", null, null, null, token);
}
