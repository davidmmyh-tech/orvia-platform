import { isTemplateKey, type TemplateKey, templates } from "@orvistra/templates";
import { serveDemoPicture } from "@/lib/demo/demo-pictures";
import { demoPictureNamed } from "@/lib/demo/demo-store";
import { readSite } from "@/lib/page-data";
import { sampleModelOf } from "@/lib/site";
import { servePicture } from "@/lib/pictures";
import { STORE_ID_HEADER } from "@/lib/storefront-api";

/**
 * A picture in a preview (docs/features/sites/preview.md): the store is the one the proxy found
 * for the token, and nothing is kept. One of its template's sample pictures (editor.md, "Every
 * page") is served from the template's files, and so is any template's sample model (a store
 * looked at in another template shows that one's, editor.md "A 3D model"); any other is the
 * store's own, asked of the API.
 */
export async function GET(request: Request, { params }: { params: Promise<{ fileId: string }> }): Promise<Response> {
  const storeId = request.headers.get(STORE_ID_HEADER);
  const { fileId } = await params;
  const template = storeId ? (await readSite(storeId, "now")).template : null;
  if (template && isTemplateKey(template) && demoPictureNamed(templates[template].demo, fileId)) return serveDemoPicture(template, [fileId]);
  const modelOf = (Object.keys(templates) as TemplateKey[]).find((key) => sampleModelOf(key) === fileId);
  if (storeId && modelOf) return serveDemoPicture(modelOf, [fileId]);
  return servePicture(storeId, fileId, "no-store");
}

/** Read per request: the build has no settings and no API (a store is known only at its first visit). */
export const dynamic = "force-dynamic";
