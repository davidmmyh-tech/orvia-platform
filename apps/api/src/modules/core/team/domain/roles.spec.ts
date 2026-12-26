import { CHAT_ROLE } from "@/modules/core/ai/ai.module";
import { AUTO_APPROVE_ROLES, can, TEAM_CHAT, instructionsOf, isRoleId, makerOf, ROLE_ABILITIES, ROLE_IDS, ROLE_TEAMS, ROLES, rolesWith } from "./roles";

describe("roles", () => {
  it("are the seven the team has, in the order they are shown", () => {
    expect(ROLE_IDS).toEqual(["chat", "social", "designer", "video", "product", "store", "web"]);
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
    expect(ROLE_IDS.map((id) => ROLES[id].output)).toEqual(["plan", "text", "media", "media", "media", "catalog", "site"]);
  });

  it("each declares its team and what it can do, from the abilities there are", () => {
    for (const id of ROLE_IDS) {
      expect(ROLE_TEAMS).toContain(ROLES[id].team);
      expect(ROLES[id].abilities.length).toBeGreaterThan(0);
      for (const ability of ROLES[id].abilities) expect(ROLE_ABILITIES).toContain(ability);
      expect(new Set(ROLES[id].abilities).size).toBe(ROLES[id].abilities.length);
    }
    expect(rolesWith("plan_tasks")).toEqual(["social", "designer", "video", "web"]);
    expect(rolesWith("direct_work")).toEqual(["video", "product"]);
    // The Web designer is asked from the site's editor, and by a plan for a landing page; it has no page of its own.
    expect(rolesWith("draft_site")).toEqual(["web"]);
    expect(can("web", "direct_work")).toBe(false);
    expect(can("product", "plan_tasks")).toBe(false);
    // A role that writes a plan is given no task by one.
    for (const id of rolesWith("plan_tasks")) expect(ROLES[id].output).not.toBe("plan");
    // A role may be both asked directly and planned (since 2026-12-25): the Videographer has its studio, and a plan may give it a task. The Product designer is still in no plan.
    expect(rolesWith("direct_work").filter((id) => can(id, "plan_tasks"))).toEqual(["video"]);
  });

  it("the Videographer makes a video from pictures, is told so, and is never approved by itself", () => {
    expect(makerOf("video")).toBe("video");
    expect(makerOf("shots")).toBe("designer");
    expect(makerOf("model3d")).toBe("product");
    expect(instructionsOf("video", "video")).toBe(ROLES.video.instructions);
    expect(ROLES.video.instructions).toContain("### Clip <number>");
    // Its clips are silent as made; the video's sound is added after, and it writes for it only when told to.
    expect(ROLES.video.instructions).toContain("The clips are made without sound");
    // What sound a video can have depends on the models set now, so its own text promises none (stage 12).
    expect(ROLES.video.instructions).not.toMatch(/instrumental music|a voiceover/);
    expect(ROLES.video.instructions).not.toContain("silent video");
    expect(ROLES.video.instructions).toContain("Add nothing that is not in the picture");
    // A person looks at every video: it costs the most.
    expect(AUTO_APPROVE_ROLES).not.toContain("video");
  });

  it("exactly one role is the Team chat and writes a campaign's plan: the one the chat records its calls for", () => {
    expect(rolesWith("team_chat")).toEqual([TEAM_CHAT]);
    expect(ROLES[TEAM_CHAT].output).toBe("plan");
    // core/ai names the role by id, since it cannot read this registry.
    expect(TEAM_CHAT).toBe(CHAT_ROLE);
  });
});
