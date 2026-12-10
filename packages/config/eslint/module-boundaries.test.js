import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import { checkImport } from "./module-boundaries.js";

const src = path.resolve("/repo/apps/dashboard/src");
const file = (p) => path.join(src, p);
const react = ["", "index"];
const nest = ["{module}.module", "{module}.jobs.module"];

test("a feature may import its own module's shared code", () => {
  assert.equal(checkImport(file("modules/approvals/features/inbox/inbox.page.tsx"), "../../shared/status", react), null);
});

test("a feature may not import another feature", () => {
  const problem = checkImport(file("modules/approvals/features/inbox/inbox.page.tsx"), "../review/review.page", react);
  assert.equal(problem?.messageId, "crossFeature");
});

test("another module is reachable only through its index", () => {
  const from = file("modules/approvals/features/inbox/inbox.page.tsx");
  assert.equal(checkImport(from, "@/modules/billing", react), null);
  assert.equal(checkImport(from, "@/modules/billing/index", react), null);
  assert.equal(checkImport(from, "@/modules/billing/shared/plan", react)?.messageId, "privateModule");
});

test("app files reach modules through their public entry", () => {
  assert.equal(checkImport(file("router.tsx"), "./modules/approvals", react), null);
  assert.equal(checkImport(file("router.tsx"), "./modules/approvals/routes", react)?.messageId, "privateModule");
});

test("nest modules are public through their module files", () => {
  const appModule = file("app.module.ts");
  assert.equal(checkImport(appModule, "./modules/health/health.module", nest), null);
  assert.equal(checkImport(appModule, "./modules/health/health.controller", nest)?.messageId, "privateModule");
});

test("package imports are ignored", () => {
  assert.equal(checkImport(file("router.tsx"), "@tanstack/react-router", react), null);
});
