import { demoStoreId, isDemoTemplate } from "@/lib/demo-rules";
import { answerPick } from "@/lib/live-pick-route";

/** One sample product's choices, for a card's dialog in the browser (docs/features/sites/demo.md). */
export async function GET(request: Request, { params }: { params: Promise<{ template: string }> }): Promise<Response> {
  const { template } = await params;
  return answerPick(isDemoTemplate(template) ? demoStoreId(template) : null, "now", `/${template}`, request);
}
