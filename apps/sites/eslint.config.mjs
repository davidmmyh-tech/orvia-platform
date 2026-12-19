/** Lint for the sites app: the same rules as the landing (no browser-native pickers included). */
import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import { nativeInputRules } from "@orvistra/config/eslint/native-inputs";

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores([".next/**", ".next-e2e/**", "out/**", "next-env.d.ts", "test-results/**", "playwright-report/**"]),
  { rules: nativeInputRules },
]);
