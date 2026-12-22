import { CHAT_ROLE } from "@/modules/core/ai/ai.module";
import { can, CHAT_LEAD, isRoleId, ROLE_ABILITIES, ROLE_IDS, ROLE_TEAMS, ROLES, rolesWith } from "./roles";

describe("roles", () => {
  it("are the seven the team has, in the order they are shown", () => {
    expect(ROLE_IDS).toEqual(["lead", "copywriter", "social", "designer", "product", "store", "web"]);
    expect(Object.keys(ROLES)).toEqual([...ROLE_IDS]);
    expect(isRoleId("designer")).toBe(true);
    expect(isRoleId("analyst")).toBe(false);
    expect(isRoleId("web")).toBe(true);
    expect(isRoleId("web-builder")).toBe(false);
  });

  it("each has its own instructions, the shared limits, an output and a cap on what it writes", () => {
    for (const id of ROLE_IDS) {
      const role = ROLES[id];
      expect(role.id).toBe(id);
      expect(role.maxOutputTokens).toBeGreaterThan(0);
      expect(role.instructions).toContain("State no price, result, number or claim");
      expect(role.instructions).toContain("the person reviews and approves it");
    }
    expect(new Set(ROLE_IDS.map((id) => ROLES[id].instructions)).size).toBe(ROLE_IDS.length);
    expect(ROLE_IDS.map((id) => ROLES[id].output)).toEqual(["plan", "text", "text", "media", "media", "catalog", "site"]);
  });

  it("each declares its team and what it can do, from the abilities there are", () => {
    for (const id of ROLE_IDS) {
      expect(ROLE_TEAMS).toContain(ROLES[id].team);
      expect(ROLES[id].abilities.length).toBeGreaterThan(0);
      for (const ability of ROLES[id].abilities) expect(ROLE_ABILITIES).toContain(ability);
      expect(new Set(ROLES[id].abilities).size).toBe(ROLES[id].abilities.length);
    }
    expect(rolesWith("plan_tasks")).toEqual(["copywriter", "social", "designer", "web"]);
    expect(rolesWith("direct_work")).toEqual(["product"]);
    // The Web designer is asked from the site's editor, and by a plan for a landing page; it has no page of its own.
    expect(rolesWith("draft_site")).toEqual(["web"]);
    expect(can("web", "direct_work")).toBe(false);
    // Every role but the one that leads the chat: it is talked to there, not on the team page.
    expect(rolesWith("talk")).toEqual(ROLE_IDS.filter((id) => !can(id, "lead_chat")));
    expect(rolesWith("talk", "marketing")).toEqual(ROLE_IDS.filter((id) => !can(id, "lead_chat")));
    expect(can("product", "plan_tasks")).toBe(false);
    // A role that writes a plan is given no task by one, and one asked directly is in no plan.
    for (const id of rolesWith("plan_tasks")) expect(ROLES[id].output).not.toBe("plan");
    for (const id of rolesWith("direct_work")) expect(can(id, "plan_tasks")).toBe(false);
  });

  it("exactly one role leads the campaign chat and writes its plan: the one the chat records its calls for", () => {
    expect(rolesWith("lead_chat")).toEqual([CHAT_LEAD]);
    expect(ROLES[CHAT_LEAD].output).toBe("plan");
    // core/ai names the role by id, since it cannot read this registry.
    expect(CHAT_LEAD).toBe(CHAT_ROLE);
  });
});
