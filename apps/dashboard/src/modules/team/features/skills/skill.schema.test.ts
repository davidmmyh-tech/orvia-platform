/** A skill's form rules (docs/features/skills.md). */
import { describe, expect, it } from "vitest";
import { SKILL_BOUNDS, skillSchema, skillValues, toSkillInput } from "./skill.schema";

const SAVED = { id: "0e000000-0000-4000-8000-000000000001", name: "Short posts", text: "Two lines at most.", roles: ["social" as const], enabled: false, updatedAt: "2026-01-05T09:00:00.000Z" };

describe("a skill's form", () => {
  it("needs a name and the skill itself, within their bounds", () => {
    const empty = skillSchema.safeParse({ name: " ", text: "", everyone: true, roles: [] });
    expect(empty.error?.issues.map((issue) => [issue.path[0], issue.message])).toEqual([
      ["name", "validation.required"],
      ["text", "validation.required"],
    ]);
    const long = skillSchema.safeParse({ name: "n".repeat(SKILL_BOUNDS.name + 1), text: "t".repeat(SKILL_BOUNDS.text + 1), everyone: true, roles: [] });
    expect(long.error?.issues.map((issue) => issue.message)).toEqual(["validation.tooLong", "validation.tooLong"]);
  });

  it("needs a role when it is not for everyone", () => {
    const none = skillSchema.safeParse({ name: "Tone", text: "Warm.", everyone: false, roles: [] });
    expect(none.error?.issues.map((issue) => [issue.path[0], issue.message])).toEqual([["roles", "team.skills.form.roles.required"]]);
    expect(skillSchema.safeParse({ name: "Tone", text: "Warm.", everyone: false, roles: ["web"] }).success).toBe(true);
  });

  it("opens a new skill for everyone and a saved one as it is", () => {
    expect(skillValues(undefined)).toEqual({ name: "", text: "", everyone: true, roles: [] });
    expect(skillValues(SAVED)).toEqual({ name: "Short posts", text: "Two lines at most.", everyone: false, roles: ["social"] });
  });

  it("sends no role for everyone, a new skill switched on and a saved one with its own switch", () => {
    expect(toSkillInput({ name: " Tone ", text: " Warm. ", everyone: true, roles: ["web"] }, undefined)).toEqual({ name: "Tone", text: "Warm.", roles: [], enabled: true });
    expect(toSkillInput({ name: "Tone", text: "Warm.", everyone: false, roles: ["web"] }, SAVED)).toEqual({ name: "Tone", text: "Warm.", roles: ["web"], enabled: false });
  });
});
