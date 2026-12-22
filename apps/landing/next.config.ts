import { fileURLToPath } from "node:url";
import type { NextConfig } from "next";

/**
 * A Next server (`output: "standalone"`), run in Docker on the VPS behind the tunnel (deploy/tunnel). Pages render
 * per request from CMS content that Next caches until a publish revalidates it
 * (lib/content.ts, app/api/revalidate). The build needs no CMS.
 */
const nextConfig: NextConfig = {
  output: "standalone",
  // The monorepo root, so the standalone output includes the workspace packages it uses.
  outputFileTracingRoot: fileURLToPath(new URL("../..", import.meta.url)),
  reactStrictMode: true,
  // Workspace packages ship TypeScript source, so Next compiles them.
  transpilePackages: ["@orvistra/brand", "@orvistra/content", "@orvistra/templates", "@orvistra/ui"],
};

export default nextConfig;
