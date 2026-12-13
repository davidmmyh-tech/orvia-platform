// Refreshes the Runware reference from Runware's public pages. Run from the repo root:
//   node docs/providers/runware/refresh.mjs
// - reference/models-api.md (in docs, committed): the generic Models API documentation.
// - plans/providers/runware/openapi (git-ignored, with plans): one OpenAPI 3.1 JSON per model,
//   plus the catalog as index.json. Too large and too changeable to commit.
// Source pages: https://runware.ai/docs/models/index.json and https://runware.ai/docs/models-api/llms-full.txt
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const openapiDir = join(here, "..", "..", "..", "plans", "providers", "runware", "openapi");
const catalogUrl = "https://runware.ai/docs/models/index.json";
const referenceUrl = "https://runware.ai/docs/models-api/llms-full.txt";
const copiedOn = new Date().toISOString().slice(0, 10);

const catalog = await (await fetch(catalogUrl)).json();
await mkdir(openapiDir, { recursive: true });
await writeFile(join(openapiDir, "index.json"), JSON.stringify(catalog, null, 2) + "\n");

let failed = [];
const queue = [...catalog];
async function worker() {
  while (queue.length) {
    const model = queue.shift();
    const res = await fetch(model.schema);
    if (!res.ok) {
      failed.push(`${model.id} (${res.status})`);
      continue;
    }
    await writeFile(join(openapiDir, `${model.id}.json`), await res.text());
  }
}
await Promise.all(Array.from({ length: 8 }, worker));

const reference = await (await fetch(referenceUrl)).text();
await writeFile(
  join(here, "reference", "models-api.md"),
  `<!-- Source: ${referenceUrl}, copied ${copiedOn}. Unedited vendor documentation. -->\n\n${reference}`,
);

console.log(`models: ${catalog.length}, failed: ${failed.length ? failed.join(", ") : "none"}, copied ${copiedOn}`);
