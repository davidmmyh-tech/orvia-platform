import { moduleRules, withParent } from "@/infra/retention/retention-rule";

/** Brand colours and fonts (docs/features/brand-assets.md). Logos and photos are files (files.files). */
export const brandRules = moduleRules("brand", [
  withParent({
    id: "brand.fonts",
    model: "WorkspaceBrand",
    parent: "Workspace",
    personalData: false,
    description: "A workspace's heading and body fonts are deleted with the workspace. When the person who last changed them is deleted, they stay without them.",
  }),
  withParent({
    id: "brand.colors",
    model: "BrandColor",
    parent: "Workspace",
    personalData: false,
    description: "A workspace's brand colours are deleted with the workspace.",
  }),
]);
