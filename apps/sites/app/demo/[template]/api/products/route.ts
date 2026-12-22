import { isTemplateKey } from "@orvistra/templates";
import { demoStoreId } from "@/lib/demo-rules";
import { answerList } from "@/lib/live-list-route";

/** One of the sample store's lists, for its page in the browser (docs/features/sites/demo.md). */
export async function GET(request: Request, { params }: { params: Promise<{ template: string }> }): Promise<Response> {
  const { template } = await params;
  return answerList(isTemplateKey(template) ? demoStoreId(template) : null, "now", request);
}
