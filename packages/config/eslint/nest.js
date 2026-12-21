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

/**
 * Vendor names of outside services. Code outside `src/infra/providers` never names one: config keys
 * are named by capability (`AI_PROVIDER_API_KEY`, `EMAIL_PROVIDER_API_KEY`), and the vendor is only
 * the value of a `*_PROVIDER` setting. Add a vendor here when its adapter is written.
 * "resend" is also a verb in our own names (resendVerification), so only its config-key form is matched.
 */
const VENDOR_NAMES = ["runware", "resend", "zernio", "xpay", "cloudflare"];
const vendorNames = [
  { selector: `Literal[value=/^(${VENDOR_NAMES.join("|")})$/i]`, message: "Do not name a vendor outside src/infra/providers: use the capability's port and its *_PROVIDER setting." },
  { selector: `Identifier[name=/(runware|zernio|xpay|cloudflare|^RESEND_)/i]`, message: "Do not name a vendor outside src/infra/providers: name config and code by capability." },
];

/** ESLint config for the NestJS API. */
const portOnly = {
  regex: "infra/providers/(.+/(adapters|contract)/|.+\\.registry$|providers\\.module$|call-provider$)",
  message: "Inject the capability's port (infra/providers/<capability>/*.port) instead.",
};

export default defineConfig([
  globalIgnores(["dist/**", "dist-*/**", "coverage/**", "src/generated/**"]),
  js.configs.recommended,
  tseslint.configs.recommended,
  {
    languageOptions: { globals: globals.node },
    plugins: { orvistra: moduleBoundaries({
        publicEntries: ["{module}.module", "{module}.jobs.module"],
        // modules/core/<name> holds the business rules; the other groups hold what one kind of
        // caller reaches. Core imports no group; a caller group imports only core (docs/architecture.md).
        groups: ["core", "admin", "public", "customer", "storefront"],
        allowedGroups: { core: [], admin: ["core"], customer: ["core"], public: ["core"], storefront: ["core"] },
      }) },
    rules: {
      "orvistra/module-boundaries": "error",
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
    files: ["src/**/*.ts"],
    ignores: ["src/infra/providers/**", "src/**/*.spec.ts"],
    rules: { "no-restricted-syntax": ["error", ...vendorNames] },
  },
  {
    // The worker runs core only: no controllers, no guards (docs/architecture.md).
    files: ["src/worker.ts", "src/worker.module.ts"],
    rules: {
      "no-restricted-imports": ["error", { ...vendorImports, patterns: [...vendorImports.patterns, { regex: "modules/(admin|customer|public|storefront)/", message: "The worker imports modules/core only." }] }],
    },
  },
  {
    // Modules depend on a capability's port, never on its adapters, registry or wiring.
    files: ["src/modules/**/*.ts"],
    rules: { "no-restricted-imports": ["error", { ...vendorImports, patterns: [...vendorImports.patterns, portOnly] }] },
  },
  {
    // One responsibility (CLAUDE.md): a controller reads the request, says who may call and calls
    // a service. The database is reached from a service, never from a controller.
    files: ["src/modules/**/*.controller.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          ...vendorImports,
          patterns: [
            ...vendorImports.patterns,
            portOnly,
            { regex: "infra/database/", message: "A controller does not touch the database: call a service (a class in the module's domain/, or the feature's *.service.ts)." },
          ],
        },
      ],
    },
  },
]);
