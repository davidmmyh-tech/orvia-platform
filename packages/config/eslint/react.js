import js from "@eslint/js";
import { defineConfig, globalIgnores } from "eslint/config";
import reactHooks from "eslint-plugin-react-hooks";
import globals from "globals";
import tseslint from "typescript-eslint";
import { moduleBoundaries } from "./module-boundaries.js";
import { nativeInputRules } from "./native-inputs.js";

/** ESLint config for the React apps (dashboard, admin). */
export default defineConfig([
  globalIgnores(["dist/**", "coverage/**", "playwright-report/**", "test-results/**"]),
  js.configs.recommended,
  tseslint.configs.recommended,
  reactHooks.configs.flat.recommended,
  {
    languageOptions: { globals: globals.browser },
    // "messages": each module's UI strings, a leaf file read by the app's lib/i18n.ts (no import cycle with pages).
    plugins: { orvia: moduleBoundaries({ publicEntries: ["", "index", "messages"] }) },
    rules: { "orvia/module-boundaries": "error", ...nativeInputRules },
  },
]);
