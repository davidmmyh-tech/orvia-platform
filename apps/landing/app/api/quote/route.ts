import { readChosenPlan } from "@/lib/chosen-plan";
import { ApiRefusal, getPackageQuote } from "@/lib/content";

/**
 * What a package with extras comes to, for the plan page (components/plan/plan-customize.tsx). The
 * API's address is this server's to know, so the browser asks here; the API works out every amount.
 */
export async function GET(request: Request): Promise<Response> {
  const chosen = readChosenPlan(new URL(request.url).searchParams);
  if (!chosen) return Response.json({ errorCode: "validation_failed" }, { status: 400 });
  try {
    const quote = await getPackageQuote(chosen);
    return quote ? Response.json({ data: quote }) : Response.json({ errorCode: "not_found" }, { status: 404 });
  } catch (error) {
    // Not on sale as chosen (an old or changed address): said as that, not as a failure.
    if (error instanceof ApiRefusal) return Response.json({ errorCode: "not_found" }, { status: 404 });
    return Response.json({ errorCode: "cms_unreachable" }, { status: 502 });
  }
}
