import { forward } from "@/lib/forward";

/** The store a shopper's browser is in, asked by the store's own page: the first call on the forward path. */
export async function GET(request: Request, { params }: { params: Promise<{ store: string }> }): Promise<Response> {
  return forward(request, (await params).store, "/store");
}
