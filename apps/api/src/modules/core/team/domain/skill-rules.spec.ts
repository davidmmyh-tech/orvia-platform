/** A skill as typed and who is told it (docs/features/skills.md). */
import { readSkill, rolesOf, SKILL_NAME_MAX, SKILL_ROLES, SKILL_TEXT_MAX, toldTo } from "./skill-rules";

describe("a skill as typed", () => {
  it("is trimmed, and a role is kept once", () => {
    expect(readSkill({ name: "  Short   posts ", text: " Two lines at most.\n", roles: ["social", "social", "designer"], enabled: true })).toEqual({
      value: { name: "Short posts", text: "Two lines at most.", roles: ["social", "designer"], enabled: true },
    });
  });

  it("needs a name and a text, each within its bound", () => {
    expect(readSkill({ name: " ", text: "", roles: [], enabled: true })).toEqual({
      problems: [
        { field: "name", rule: "required" },
        { field: "text", rule: "required" },
      ],
    });
    expect(readSkill({ name: "n".repeat(SKILL_NAME_MAX + 1), text: "t".repeat(SKILL_TEXT_MAX + 1), roles: [], enabled: true })).toEqual({
      problems: [
        { field: "name", rule: "too_long" },
        { field: "text", rule: "too_long" },
      ],
    });
    expect("value" in readSkill({ name: "n".repeat(SKILL_NAME_MAX), text: "t".repeat(SKILL_TEXT_MAX), roles: [], enabled: false })).toBe(true);
  });

  it("refuses a role the team does not have, and the one that writes nothing", () => {
    expect(readSkill({ name: "Tone", text: "Warm.", roles: ["copywriter"], enabled: true })).toEqual({ problems: [{ field: "roles", rule: "unknown" }] });
    expect(readSkill({ name: "Tone", text: "Warm.", roles: ["product"], enabled: true })).toEqual({ problems: [{ field: "roles", rule: "unknown" }] });
    expect(SKILL_ROLES).toEqual(["chat", "social", "designer", "video", "store", "web"]);
  });
});

describe("who is told a skill", () => {
  it("every role when it names none, else the roles it names, and nobody while it is off", () => {
    expect(toldTo({ roles: [], enabled: true }, "web")).toBe(true);
    expect(toldTo({ roles: ["social"], enabled: true }, "social")).toBe(true);
    expect(toldTo({ roles: ["social"], enabled: true }, "designer")).toBe(false);
    expect(toldTo({ roles: [], enabled: false }, "social")).toBe(false);
  });

  it("forgets a kept role the team no longer has", () => {
    expect(rolesOf(["social", "copywriter", "product", "web"])).toEqual(["social", "web"]);
  });
});
