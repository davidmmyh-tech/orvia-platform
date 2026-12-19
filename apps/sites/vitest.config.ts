import { defineConfig } from "vitest/config";

/** The rules of the request path, on their own: no Next server, no API, no Redis. */
export default defineConfig({
  test: {
    environment: "node",
    include: ["lib/**/*.test.ts"],
  },
});
