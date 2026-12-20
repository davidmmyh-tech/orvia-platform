import { forward } from "@/lib/forward";

/** The store a shopper's browser is in, asked by the store's own page: the first call on the forward path. */
export async function GET(request: Request, { params }: { params: Promise<{ store: string }> }): Promise<Response> {
  return forward(request, (await params).store, "/store");
}

/** Read per request: the build has no settings and no API (a store is known only at its first visit). */
export const dynamic = "force-dynamic";
