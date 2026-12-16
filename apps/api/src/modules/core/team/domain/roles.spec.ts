import { isRoleId, ROLE_IDS, ROLES } from "./roles";

describe("roles", () => {
  it("are the five the team has, in the order they are shown", () => {
    expect(ROLE_IDS).toEqual(["strategist", "copywriter", "social", "designer", "product"]);
    expect(Object.keys(ROLES)).toEqual([...ROLE_IDS]);
    expect(isRoleId("designer")).toBe(true);
    expect(isRoleId("analyst")).toBe(false);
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
    expect(ROLE_IDS.map((id) => ROLES[id].output)).toEqual(["plan", "text", "text", "media", "media"]);
  });
});
