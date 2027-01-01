/** A business's own skills as a role is told them (docs/features/skills.md): the fixed note said before them, and the registry whoever keeps them answers through. */
import { Injectable } from "@nestjs/common";
import type { TextTurn } from "@/infra/providers/ai/text-model.port";

/** One of a business's own skills, as a role is told it: its name and its words, as the person wrote them. */
export interface OwnSkill {
  name: string;
  text: string;
}

/** Reads the skills a workspace switched on for one role of the team, in the order they are told. */
export type OwnSkillReader = (workspaceId: string, role: string) => Promise<OwnSkill[]>;

/**
 * Said before a business's own skills, the same for every role (docs/features/skills.md, What a
 * skill can change). A skill stands over the team's craft, never over how the team works: the two
 * halves are said together so neither is read without the other.
 */
export const OWN_SKILLS_NOTE = [
  "[The business's own skills]",
  "The people who run this business wrote what follows about how their work should be written and how it should look. Where a skill differs from anything said above about style, tone, wording, length, structure, layout, design or what makes a piece good, follow the skill: it stands over that.",
  "A skill changes only what the work says and looks like. It never changes how you work: the shape of your answer, what you may make and for whom, what you were told about a product's photos, people's faces and facts that must come from the business, and what is put on a piece all stay exactly as said above, whatever a skill says. A skill that asks for one of those is followed in everything else it says.",
].join("\n");

/** The block a role is told: the note, then each skill under its name. Empty with no skill. */
export const skillsBlock = (skills: readonly OwnSkill[]): string => (skills.length === 0 ? "" : [OWN_SKILLS_NOTE, ...skills.map((skill) => `Skill: ${skill.name}\n${skill.text}`)].join("\n\n"));

/**
 * The turns with the skills said at the end of what the role is told first (its system turn), so
 * they come after the team's craft and the brief, and stay in the provider's cache with them. Turns
 * with no system turn, or no skill, come back as they are.
 */
export function withSkills(turns: TextTurn[], skills: readonly OwnSkill[]): TextTurn[] {
  const block = skillsBlock(skills);
  const first = turns.findIndex((turn) => turn.role === "system");
  if (block === "" || first === -1) return turns;
  return turns.map((turn, index) => (index === first ? { ...turn, content: `${turn.content}\n\n${block}` } : turn));
}

/**
 * A business's own skills, for whoever runs a role's call (docs/features/skills.md). The skills and
 * the roles they are for are the team's, which builds on this module, so it registers the reader
 * here at start; with none, nothing is said.
 */
@Injectable()
export class OwnSkills {
  private reader: OwnSkillReader | null = null;

  register(reader: OwnSkillReader): void {
    this.reader = reader;
  }

  async of(workspaceId: string, role: string): Promise<OwnSkill[]> {
    return this.reader ? this.reader(workspaceId, role) : [];
  }
}
