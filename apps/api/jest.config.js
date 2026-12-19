/**
 * One Jest project per test type (SETUP.md step 3, testing skill).
 * Plain JS so Jest needs no TypeScript loader for its own config.
 *
 * NestJS 12 packages are ESM only. The scripts run Jest with
 * `--experimental-vm-modules` so Jest can require them.
 * @type {import('jest').Config}
 */
const shared = {
  rootDir: ".",
  testEnvironment: "node",
  // Workspace packages (@orvistra/content) resolve to their TypeScript source in tests, to dist at runtime.
  testEnvironmentOptions: { customExportConditions: ["orvistra-source", "node", "node-addons"] },
  moduleFileExtensions: ["ts", "js", "json"],
  // Relative ".js" imports (the generated Prisma client) point at .ts sources in tests.
  // "@/" is src/ (tsconfig paths).
  moduleNameMapper: { "^(\\.{1,2}/.*)\\.js$": "$1", "^@/(.*)$": "<rootDir>/src/$1" },
  transform: { "^.+\\.ts$": ["ts-jest", { tsconfig: "tsconfig.spec.json" }] },
  setupFiles: ["<rootDir>/test/setup-env.ts"],
};

module.exports = {
  // Integration tests sign people in (password hashing) and run four files at a time: past Jest's
  // 5 s default on a busy machine. Jest reads this here only, never inside a project.
  testTimeout: 30_000,
  projects: [
    { ...shared, displayName: "unit", testMatch: ["<rootDir>/src/**/*.spec.ts"] },
    {
      ...shared,
      displayName: "integration",
      testMatch: ["<rootDir>/test/integration/**/*.int-spec.ts"],
      globalSetup: "<rootDir>/test/integration/global-setup.ts",
    },
    { ...shared, displayName: "e2e", testMatch: ["<rootDir>/test/e2e/**/*.e2e-spec.ts"] },
  ],
};
