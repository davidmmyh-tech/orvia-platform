import { defineConfig } from "vitest/config";

/** The form hook needs a DOM (localStorage, React); the rest runs there too. */
export default defineConfig({ test: { environment: "jsdom" } });
