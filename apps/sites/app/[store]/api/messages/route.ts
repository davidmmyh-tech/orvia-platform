/** The store's host's way to send a message from the contact form or the away bubble (sites/messages.md). */
import { forward } from "@/lib/forward";

/** A shopper's message to this store, sent on to the API (docs/features/sites/messages.md). */
export async function POST(request: Request, { params }: { params: Promise<{ store: string }> }): Promise<Response> {
  return forward(request, (await params).store, "/messages");
}
