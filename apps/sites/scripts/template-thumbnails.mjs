/**
 * Takes each template's thumbnail (docs/features/sites/demo.md): the top of its demo store's home
 * page, in each language, saved with the template (`packages/templates/thumbnails/<key>.<lang>.jpg`).
 * Run again after a template's look or its sample store changes, with the sites app running:
 *
 *   pnpm --filter @orvistra/sites thumbnails            (the demo at http://demo.localhost:3001)
 *   DEMO_URL=https://demo.<stores domain> pnpm --filter @orvistra/sites thumbnails
 *   TEMPLATES=horizon pnpm --filter @orvistra/sites thumbnails     (only these templates)
 */
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const DEMO_URL = process.env.DEMO_URL ?? "http://demo.localhost:3001";
// `TEMPLATES=horizon` takes only those named.
const TEMPLATES = process.env.TEMPLATES?.split(",") ?? ["essential", "showcase", "horizon", "premiere", "bazaar"];
const LANGUAGES = ["en", "ar"];
const out = fileURLToPath(new URL("../../../packages/templates/thumbnails/", import.meta.url));
mkdirSync(out, { recursive: true });

// WebGL in a browser with no screen: a 3D model is drawn in software.
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
try {
  // A desktop page, saved at half its size: 1280 × 800 drawn, 640 × 400 kept.
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 0.5 });
  const page = await context.newPage();
  for (const template of TEMPLATES)
    for (const language of LANGUAGES) {
      const path = `/${template}${language === "en" ? "" : `/${language}`}`;
      const res = await page.goto(`${DEMO_URL}${path}`, { waitUntil: "networkidle" });
      if (!res?.ok()) throw new Error(`${path} answered ${String(res?.status())}`);
      // A 3D model is taken once it is drawn, never its empty stage; one that fails stops the run.
      for (const stage of await page.locator("[data-model]").all()) {
        await stage.scrollIntoViewIfNeeded();
        await page.waitForFunction((element) => element.dataset.model !== "waiting", await stage.elementHandle(), { timeout: 60_000 });
        if ((await stage.getAttribute("data-model")) !== "ready") throw new Error(`${path}: the 3D model did not load`);
      }
      await page.evaluate(() => window.scrollTo(0, 0));
      // Its fade in, and a turn to a good angle.
      await page.waitForTimeout(1500);
      // The demo's own banner says it is a sample: the thumbnail shows the store alone.
      // Neither is the dev server's badge, when it is a dev server that answers.
      await page.evaluate(() => {
        document.querySelector('[data-testid="demo-banner"]')?.remove();
        for (const badge of document.querySelectorAll("nextjs-portal")) badge.remove();
      });
      await page.screenshot({ path: `${out}${template}.${language}.jpg`, type: "jpeg", quality: 80 });
      console.log(`${template}.${language}.jpg`);
    }
} finally {
  await browser.close();
}
