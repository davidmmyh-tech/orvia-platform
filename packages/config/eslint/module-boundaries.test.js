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

test("grouped nest modules (modules/<group>/<name>) are public through their module files", () => {
  const groups = ["admin", "public"];
  const appModule = file("app.module.ts");
  assert.equal(checkImport(appModule, "./modules/admin/admin.module", nest, groups), null);
  assert.equal(checkImport(appModule, "./modules/admin/auth/auth.module", nest, groups), null);
  assert.equal(checkImport(appModule, "./modules/admin/auth/domain/password", nest, groups)?.messageId, "privateModule");
  const publicFile = file("modules/public/health/features/check/check.controller.ts");
  assert.equal(checkImport(publicFile, "../../../../admin/content/content.module", nest, groups), null);
  assert.equal(checkImport(publicFile, "../../../../admin/content/domain/dto", nest, groups)?.messageId, "privateModule");
  // Within one grouped module, its own files are free.
  assert.equal(checkImport(file("modules/admin/auth/auth.module.ts"), "./domain/password", nest, groups), null);
});

test("groups import only from the groups allowed for them", () => {
  const groups = ["core", "admin", "customer", "public"];
  const allowed = { core: [], admin: ["core"], customer: ["core"], public: ["core"] };
  const check = (from, spec) => checkImport(file(from), spec, nest, groups, allowed)?.messageId ?? null;
  assert.equal(check("modules/admin/billing/features/payments/payments.controller.ts", "@/modules/core/billing/billing.module"), null);
  assert.equal(check("modules/core/billing/domain/payments.ts", "@/modules/core/flags/flags.module"), null);
  assert.equal(check("modules/core/billing/domain/payments.ts", "@/modules/customer/auth/auth.module"), "crossGroup");
  assert.equal(check("modules/admin/users/users.module.ts", "@/modules/customer/auth/auth.module"), "crossGroup");
  assert.equal(check("modules/public/packages/packages.module.ts", "@/modules/admin/packages/packages.module"), "crossGroup");
  // Modules of one group may use each other, and files outside modules/ are free.
  assert.equal(check("modules/admin/staff/staff.module.ts", "@/modules/admin/auth/auth.module"), null);
  assert.equal(check("app.module.ts", "./modules/admin/admin.module"), null);
});

test("package imports are ignored", () => {
  assert.equal(checkImport(file("router.tsx"), "@tanstack/react-router", react), null);
});
