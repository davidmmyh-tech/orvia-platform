import type { NextConfig } from "next";

/**
 * Fully static site: `next build` writes plain HTML, CSS and JS to `out/`.
 * No server renders pages at request time. Host `out/` on any static host or CDN.
 */
const nextConfig: NextConfig = {
  output: "export",
  reactStrictMode: true,
  // Workspace packages ship TypeScript source, so Next compiles them.
  transpilePackages: ["@orvia/brand", "@orvia/content", "@orvia/ui"],
};

export default nextConfig;
