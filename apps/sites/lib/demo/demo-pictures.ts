import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { DEMO_PICTURE_VERSION, templates } from "@orvistra/templates";
import { isDemoTemplate } from "@/lib/demo-rules";
import { demoPictureNamed } from "./demo-store";

/**
 * A sample store's picture (docs/features/sites/demo.md), from the files kept with its template
 * (`packages/templates/demo-pictures/<template>/<name>/`). Asked by id: at a copy's own address,
 * which has the version in it and is kept for a year, or plainly, answered with its largest width.
 * Only a file the sample names is read.
 */
const FOLDER = join(process.cwd(), "../../packages/templates/demo-pictures");
const TYPES: Record<string, string> = { webp: "image/webp", png: "image/png", jpg: "image/jpeg", glb: "model/gltf-binary", mp4: "video/mp4" };
const missing = (): Response => new Response(null, { status: 404, headers: { "cache-control": "no-store" } });

export async function serveDemoPicture(template: string, path: string[]): Promise<Response> {
  if (!isDemoTemplate(template)) return missing();
  const [fileId = "", version, asked, ...more] = path;
  const picture = demoPictureNamed(templates[template].demo, fileId);
  if (!picture || more.length > 0 || (version !== undefined && version !== DEMO_PICTURE_VERSION)) return missing();
  // A model is its one file; a picture, plainly asked, is its largest width. A film is asked for whole, at its copy's address (`ScrollFilm`).
  const widths = picture.names.filter((name) => name.endsWith(".webp") || name.endsWith(".glb"));
  const name = version === undefined ? widths[widths.length - 1] : asked;
  if (!name || !picture.names.includes(name)) return missing();
  let bytes: Buffer;
  try {
    bytes = await readFile(join(FOLDER, template, picture.name, name));
  } catch {
    return missing();
  }
  const kept = version === undefined ? "public, max-age=3600" : "public, max-age=31536000, immutable";
  return new Response(new Uint8Array(bytes), { headers: { "content-type": TYPES[name.split(".").pop() ?? ""] ?? "application/octet-stream", "cache-control": kept, "x-content-type-options": "nosniff" } });
}
