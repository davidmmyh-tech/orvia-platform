import { serveDemoPicture } from "@/lib/demo/demo-pictures";

/** A sample store's picture (docs/features/sites/demo.md): the files kept with its template. */
export async function GET(_request: Request, { params }: { params: Promise<{ template: string; path: string[] }> }): Promise<Response> {
  const { template, path } = await params;
  return serveDemoPicture(template, path);
}
