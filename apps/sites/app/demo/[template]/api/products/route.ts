import { demoStoreId, isDemoTemplate } from "@/lib/demo-rules";
import { answerList } from "@/lib/live-list-route";

/** One of the sample store's lists, for its page in the browser (docs/features/sites/demo.md). */
export async function GET(request: Request, { params }: { params: Promise<{ template: string }> }): Promise<Response> {
  const { template } = await params;
  return answerList(isDemoTemplate(template) ? demoStoreId(template) : null, "now", request);
}
