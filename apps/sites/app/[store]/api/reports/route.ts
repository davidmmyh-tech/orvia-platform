import { forward } from "@/lib/forward";

/** A visitor's report about this store, sent on to the API (docs/features/sites/abuse-controls.md). */
export async function POST(request: Request, { params }: { params: Promise<{ store: string }> }): Promise<Response> {
  return forward(request, (await params).store, "/store/reports");
}
