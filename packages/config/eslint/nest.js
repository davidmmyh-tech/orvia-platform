import js from "@eslint/js";
import { defineConfig, globalIgnores } from "eslint/config";
import globals from "globals";
import tseslint from "typescript-eslint";
import { moduleBoundaries } from "./module-boundaries.js";

/** ESLint config for the NestJS API. */
export default defineConfig([
  globalIgnores(["dist/**", "coverage/**", "src/generated/**"]),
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
]);
