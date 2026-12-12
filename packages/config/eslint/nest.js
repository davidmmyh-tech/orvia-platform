import js from "@eslint/js";
import { defineConfig, globalIgnores } from "eslint/config";
import globals from "globals";
import tseslint from "typescript-eslint";
import { moduleBoundaries } from "./module-boundaries.js";

/**
 * Vendor SDKs of outside services. Only their adapter may import them (plans/04).
 * Add a vendor here when its package is installed.
 */
const VENDOR_PACKAGES = ["resend", "stripe", "@paddle/paddle-node-sdk", "openai", "@anthropic-ai/sdk"];
const ADAPTER_FILES = "src/infra/providers/*/adapters/**";

const vendorImports = {
  paths: VENDOR_PACKAGES.map((name) => ({ name, message: `Only an adapter in ${ADAPTER_FILES} may import a vendor SDK.` })),
  patterns: [{ group: VENDOR_PACKAGES.map((name) => `${name}/*`), message: `Only an adapter in ${ADAPTER_FILES} may import a vendor SDK.` }],
};

/** ESLint config for the NestJS API. */
export default defineConfig([
  globalIgnores(["dist/**", "dist-worker/**", "dist-e2e-*/**", "coverage/**", "src/generated/**"]),
  js.configs.recommended,
  tseslint.configs.recommended,
  {
    languageOptions: { globals: globals.node },
    plugins: { orvia: moduleBoundaries({
        publicEntries: ["{module}.module", "{module}.jobs.module"],
        // Modules are grouped by who calls them: modules/admin/<name>, modules/public/<name>.
        groups: ["admin", "public", "customer"],
      }) },
    rules: {
      "orvia/module-boundaries": "error",
      // Logs go through the pino logger (backend-logging skill).
      "no-console": "error",
    },
  },
  {
    files: ["src/**/*.ts"],
    ignores: [ADAPTER_FILES],
    rules: { "no-restricted-imports": ["error", vendorImports] },
  },
  {
    // Modules depend on a capability's port, never on its adapters, registry or wiring.
    files: ["src/modules/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          ...vendorImports,
          patterns: [
            ...vendorImports.patterns,
            {
              regex: "infra/providers/(.+/(adapters|contract)/|.+\\.registry$|providers\\.module$|call-provider$)",
              message: "Inject the capability's port (infra/providers/<capability>/*.port) instead.",
            },
          ],
        },
      ],
    },
  },
]);
