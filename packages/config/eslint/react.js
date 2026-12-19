import js from "@eslint/js";
import { defineConfig, globalIgnores } from "eslint/config";
import reactHooks from "eslint-plugin-react-hooks";
import globals from "globals";
import tseslint from "typescript-eslint";
import { moduleBoundaries } from "./module-boundaries.js";
import { nativeInputRules } from "./native-inputs.js";

/** ESLint config for the React apps (dashboard, admin). */
export default defineConfig([
  globalIgnores(["dist/**", "dist-e2e/**", "coverage/**", "playwright-report/**", "test-results/**"]),
  js.configs.recommended,
  tseslint.configs.recommended,
  reactHooks.configs.flat.recommended,
  {
    languageOptions: { globals: globals.browser },
    // "messages": each module's UI strings, a leaf file read by the app's lib/i18n.ts (no import cycle with pages).
    plugins: { orvistra: moduleBoundaries({ publicEntries: ["", "index", "messages"] }) },
    rules: {
      "orvistra/module-boundaries": "error",
      ...nativeInputRules,
      // API calls live in services (`<module>.service.ts`); hooks and queries call the service.
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "@/lib/api",
              importNames: ["api"],
              message: "Call the API from the module's *.service.ts; hooks and queries call that service.",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["**/*.service.ts"],
    rules: { "no-restricted-imports": "off" },
  },
]);
