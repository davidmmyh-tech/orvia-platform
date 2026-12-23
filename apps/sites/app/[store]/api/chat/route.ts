/** The store's host's way to its chat (sites/messages.md): read the bubble's state and this browser's chat, or start one; the new chat's token goes into the HttpOnly cookie and never to the page. */
import { cookies } from "next/headers";
import { CHAT_COOKIE, chatCookie, chatToken } from "@/lib/chat-rules";
import { forward } from "@/lib/forward";

type Params = { params: Promise<{ store: string }> };

/** The chat bubble's state and the shopper's chat (docs/features/sites/messages.md). */
export async function GET(request: Request, { params }: Params): Promise<Response> {
  const token = chatToken((await cookies()).get(CHAT_COOKIE)?.value);
  return forward(request, (await params).store, "/chat", null, null, null, token);
}

/**
 * The first line, which starts a chat. The API answers its token once: it goes into an HttpOnly
 * cookie on the store's host and never to the page's script.
 */
export async function POST(request: Request, { params }: Params): Promise<Response> {
  const res = await forward(request, (await params).store, "/chat");
  if (res.status !== 201) return res;
  const sent = (await res.json()) as { data: { chat: unknown; token: string | null } };
  const headers = new Headers({ "cache-control": "no-store" });
  const token = chatToken(sent.data.token);
  const secure = new URL(request.url).protocol === "https:" || request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() === "https";
  if (token) headers.set("set-cookie", chatCookie(token, secure));
  return Response.json({ data: { chat: sent.data.chat, token: null } }, { status: 201, headers });
}
