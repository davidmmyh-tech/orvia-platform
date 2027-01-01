/** A business's own skills as a role is told them (docs/features/skills.md). */
import { OWN_SKILLS_NOTE, skillsBlock, withSkills } from "./own-skills";

const SKILLS = [
  { name: "Short posts", text: "Never more than two lines." },
  { name: "No emoji", text: "Write with no emoji at all." },
];

describe("a business's own skills, as a role is told them", () => {
  it("says the note once, then each skill under its name, in order", () => {
    expect(skillsBlock(SKILLS)).toBe(`${OWN_SKILLS_NOTE}\n\nSkill: Short posts\nNever more than two lines.\n\nSkill: No emoji\nWrite with no emoji at all.`);
    expect(skillsBlock([])).toBe("");
  });

  it("says that a skill stands over the craft and never over how the team works", () => {
    expect(OWN_SKILLS_NOTE).toContain("it stands over that");
    expect(OWN_SKILLS_NOTE).toContain("It never changes how you work");
  });

  it("puts them at the end of the first system turn and leaves every other turn alone", () => {
    const turns = [
      { role: "system" as const, content: "Instructions\n\nBrief" },
      { role: "user" as const, content: "Context" },
      { role: "user" as const, content: "Write a post" },
    ];
    const told = withSkills(turns, SKILLS);
    expect(told[0]!.content).toBe(`Instructions\n\nBrief\n\n${skillsBlock(SKILLS)}`);
    expect(told.slice(1)).toEqual(turns.slice(1));
    expect(turns[0]!.content).toBe("Instructions\n\nBrief");
  });

  it("changes nothing with no skill or no system turn", () => {
    const turns = [{ role: "user" as const, content: "Write a post" }];
    expect(withSkills(turns, SKILLS)).toBe(turns);
    const system = [{ role: "system" as const, content: "Instructions" }];
    expect(withSkills(system, [])).toBe(system);
  });
});
