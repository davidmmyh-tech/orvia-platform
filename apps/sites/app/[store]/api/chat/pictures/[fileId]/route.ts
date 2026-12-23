/** A picture of this browser's chat, through the store's own host (sites/messages.md): the API answers only pictures of the chat the cookie names. */
import { cookies } from "next/headers";
import { CHAT_COOKIE, chatPictureAddress, chatPictureOf, chatToken } from "@/lib/chat-rules";
import { forward } from "@/lib/forward";

/** A picture of the shopper's own chat, or its thumbnail (docs/features/sites/messages.md). */
export async function GET(request: Request, { params }: { params: Promise<{ store: string; fileId: string }> }): Promise<Response> {
  const { store, fileId } = await params;
  const id = chatPictureOf(chatPictureAddress(fileId));
  if (!id) return new Response(null, { status: 404 });
  const thumbnail = new URL(request.url).searchParams.get("variant") === "thumbnail";
  const token = chatToken((await cookies()).get(CHAT_COOKIE)?.value);
  return forward(request, store, `/chat/pictures/${id}${thumbnail ? "?variant=thumbnail" : ""}`, null, null, null, token);
}
