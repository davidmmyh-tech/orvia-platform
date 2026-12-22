import { fileURLToPath } from "node:url";
import type { NextConfig } from "next";

/**
 * Every store's pages (docs/features/sites/request-path.md): a Next server (`output: "standalone"`), run
 * in Docker on the VPS behind the tunnel (deploy/tunnel), apart from the landing. `proxy.ts` turns a host into its
 * store; pages are cached per store. The build needs no API.
 */
/** Set by the e2e run only: it builds into a folder of its own, so it never touches the one `pnpm dev` runs from. */
const e2eDistDir = process.env.SITES_DIST_DIR;

const nextConfig: NextConfig = {
  // The e2e run serves its build with `next start`, which does not serve a standalone one.
  output: e2eDistDir ? undefined : "standalone",
  // The monorepo root, so the standalone output includes what it uses from the workspace.
  outputFileTracingRoot: fileURLToPath(new URL("../..", import.meta.url)),
  distDir: e2eDistDir || ".next",
  // The sample stores' pictures are read from disk (lib/demo/demo-pictures.ts), so the build is told to keep them.
  outputFileTracingIncludes: { "/demo/[template]/media/[...path]": ["../../packages/templates/demo-pictures/**"] },
  // Workspace packages ship their source.
  transpilePackages: ["@orvistra/brand", "@orvistra/i18n", "@orvistra/templates"],
  reactStrictMode: true,
  poweredByHeader: false,
};

export default nextConfig;
