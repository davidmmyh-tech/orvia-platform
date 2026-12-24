/** How long custom design requests are kept (docs/features/sites/custom-designs.md). */
import { custom, keep, moduleRules, withParent } from "@/infra/retention/retention-rule";
import { DesignUpkeep } from "./domain/design-upkeep";

export const designsRules = moduleRules("designs", [
  withParent({
    id: "designs.requests",
    model: "DesignRequest",
    parent: "Workspace",
    personalData: true,
    description: "A store's design requests (what the merchant wrote, who sent it, staff's price and reasons) are kept while the workspace exists and go with it. Their payments are money records and stay apart, under billing's rules.",
  }),
  withParent({ id: "designs.references", model: "DesignReference", parent: "DesignRequest", personalData: true, description: "A request's references (links and what the merchant likes about them) go with it." }),
  custom({
    id: "designs.reference_pictures",
    model: "DesignReference",
    personalData: true,
    description: "A reference's picture is deleted 30 days after its request ended (delivered, declined or cancelled), and at once with the workspace. The link and the note stay, marked as having lost the picture. One uploaded and never sent with a request goes after a day (files.made_unsaved).",
    run: async (ctx) => {
      const upkeep = ctx.get(DesignUpkeep);
      if (ctx.mode === "dry") return { rowsDeleted: await upkeep.countPicturesDue(), rowsAnonymised: 0 };
      const { removed, moreLeft } = await upkeep.removeDuePictures(ctx.outOfTime);
      return { rowsDeleted: removed, rowsAnonymised: 0, moreLeft };
    },
  }),
  withParent({ id: "designs.grants", model: "TemplateGrant", parent: "Account", personalData: false, description: "Which accounts may choose a private template: kept while the account exists, or until staff take it back." }),
  keep({ id: "designs.settings", model: "DesignSetting", personalData: false, description: "Custom designs' default price: one row.", reason: "A setting with a single current row. There is nothing to age out.", reviewBy: "2027-12-23" }),
]);
