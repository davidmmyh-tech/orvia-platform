import path from "node:path";

/**
 * Enforces the module and feature rules in SETUP.md (step 0.3):
 * 1. A feature never imports from another feature.
 * 2. Code outside a module reaches it only through its public entry.
 * 3. With `allowedGroups`, a group of modules imports only from the groups listed for it
 *    (docs/architecture.md: core imports no group, the caller groups import only core).
 *
 * Only relative imports and the "@/" alias (= src/) are checked; packages are free.
 */

const MODULE_PATH = /[\\/]src[\\/]modules[\\/]([^\\/]+)(?:[\\/](.+))?$/;
const SOURCE_EXT = /\.(?:[cm]?[jt]sx?)$/;

/**
 * Where a file sits: its module, path inside the module and feature.
 * With `groups` (for example admin, public), `modules/<group>/<name>` is the module
 * `<group>/<name>`, and files directly in `modules/<group>/` belong to the group's own module.
 */
export function locate(file, groups = []) {
  const normalized = path.resolve(file);
  const match = MODULE_PATH.exec(normalized);
  if (!match) return null;
  const [, first, rest = ""] = match;
  let moduleName = first;
  let inner = rest.replace(SOURCE_EXT, "").split(/[\\/]/).filter(Boolean);
  if (groups.includes(first) && inner.length > 1) {
    moduleName = `${first}/${inner[0]}`;
    inner = inner.slice(1);
  }
  return {
    module: moduleName,
    name: moduleName.split("/").pop(),
    inner: inner.join("/"),
    feature: inner[0] === "features" ? (inner[1] ?? null) : null,
  };
}

function srcRootOf(file) {
  const normalized = path.resolve(file);
  const index = normalized.search(/[\\/]src[\\/]/);
  return index === -1 ? null : normalized.slice(0, index + 4);
}

/** Absolute target of an import, or null for package imports. */
export function resolveImport(fromFile, specifier) {
  if (specifier.startsWith(".")) return path.resolve(path.dirname(fromFile), specifier);
  if (specifier.startsWith("@/")) {
    const root = srcRootOf(fromFile);
    return root ? path.join(root, specifier.slice(2)) : null;
  }
  return null;
}

/** Problem with one import, or null when it is allowed. */
export function checkImport(fromFile, specifier, publicEntries, groups = [], allowedGroups = null) {
  const target = resolveImport(fromFile, specifier);
  if (!target) return null;
  const to = locate(target, groups);
  if (!to) return null;
  const from = locate(fromFile, groups);

  if (from && from.module === to.module) {
    if (from.feature && to.feature && from.feature !== to.feature) {
      return { messageId: "crossFeature", data: { from: from.feature, to: to.feature, module: to.module } };
    }
    return null;
  }

  const fromGroup = from ? groupOf(from, groups) : null;
  const toGroup = groupOf(to, groups);
  if (allowedGroups && fromGroup && toGroup && fromGroup !== toGroup && !(allowedGroups[fromGroup] ?? []).includes(toGroup)) {
    return { messageId: "crossGroup", data: { from: fromGroup, to: toGroup, allowed: (allowedGroups[fromGroup] ?? []).join(", ") || "no other group" } };
  }

  const allowed = publicEntries.map((entry) => entry.replaceAll("{module}", to.name));
  if (allowed.includes(to.inner)) return null;
  const names = [...new Set(allowed.map((entry) => entry || "index"))];
  return { messageId: "privateModule", data: { module: to.module, entries: names.join(", ") } };
}

/** The group a located file belongs to (modules/<group>/...), or null when its module is not in one. */
function groupOf(location, groups) {
  const first = location.module.split("/")[0];
  return groups.includes(first) ? first : null;
}

/**
 * @param {{ publicEntries: string[], groups?: string[], allowedGroups?: Record<string, string[]> }} options
 * "" and "index" mean the module folder's index file. `groups` are folders under modules/ that hold
 * modules instead of being one. `allowedGroups` lists, per group, the other groups it may import from.
 */
export function moduleBoundaries({ publicEntries, groups = [], allowedGroups = null }) {
  const rule = {
    meta: {
      type: "problem",
      messages: {
        crossFeature:
          "Feature '{{from}}' must not import from feature '{{to}}'. Move shared code to the '{{module}}' module's shared folder.",
        privateModule: "Import module '{{module}}' only through its public entry ({{entries}}).",
        crossGroup: "Group '{{from}}' must not import from group '{{to}}' (it may import: {{allowed}}). Shared rules belong in core.",
      },
      schema: [],
    },
    create(context) {
      const file = context.filename;
      const check = (node) => {
        const source = node.source;
        if (!source || source.type !== "Literal" || typeof source.value !== "string") return;
        const problem = checkImport(file, source.value, publicEntries, groups, allowedGroups);
        if (problem) context.report({ node: source, ...problem });
      };
      return {
        ImportDeclaration: check,
        ExportNamedDeclaration: check,
        ExportAllDeclaration: check,
        ImportExpression: check,
      };
    },
  };
  return { rules: { "module-boundaries": rule } };
}
