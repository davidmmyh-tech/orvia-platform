/** The rules of a workspace's own skills (docs/features/skills.md): how many it keeps, what one may hold, which roles it can be for and who is told it. Pure. */
import { makerOf, ROLE_IDS, type RoleId } from "./roles";

/** The most skills a workspace keeps, and the bounds of one (docs/features/skills.md): together they bound what is added to every call of a role. */
export const SKILLS_MAX = 10;
export const SKILL_NAME_MAX = 60;
export const SKILL_TEXT_MAX = 1500;

/**
 * The roles a skill can be for: every role that writes. The maker of a 3D model is told nothing in
 * words (the model is made from the photos alone), so a skill would have nothing to change there.
 */
export const SKILL_ROLES: readonly RoleId[] = ROLE_IDS.filter((id) => id !== makerOf("model3d"));
const forSkill = (id: string): id is RoleId => (SKILL_ROLES as readonly string[]).includes(id);

/** A skill as kept: `roles` empty means every role of the team. */
export interface SkillValue {
  name: string;
  text: string;
  roles: RoleId[];
  enabled: boolean;
}

export interface SkillProblem {
  field: "name" | "text" | "roles";
  rule: "required" | "too_long" | "unknown";
}

/** What was typed, trimmed and checked: a name and a text are needed, a role must be one a skill can be for (`SKILL_ROLES`), each once. */
export function readSkill(input: { name: string; text: string; roles: readonly string[]; enabled: boolean }): { value: SkillValue } | { problems: SkillProblem[] } {
  const problems: SkillProblem[] = [];
  const name = input.name.trim().replace(/\s+/g, " ");
  const text = input.text.trim();
  if (name === "") problems.push({ field: "name", rule: "required" });
  else if (name.length > SKILL_NAME_MAX) problems.push({ field: "name", rule: "too_long" });
  if (text === "") problems.push({ field: "text", rule: "required" });
  else if (text.length > SKILL_TEXT_MAX) problems.push({ field: "text", rule: "too_long" });
  const roles = [...new Set(input.roles)];
  if (!roles.every(forSkill)) problems.push({ field: "roles", rule: "unknown" });
  return problems.length > 0 ? { problems } : { value: { name, text, roles: roles.filter(forSkill), enabled: input.enabled } };
}

/** The roles kept with a skill, without one a skill can no longer be for. */
export const rolesOf = (stored: readonly string[]): RoleId[] => stored.filter(forSkill);

/** Whether a role is told a skill: it is switched on, and it is for every role or names this one. */
export const toldTo = (skill: { roles: readonly string[]; enabled: boolean }, role: string): boolean => skill.enabled && (skill.roles.length === 0 || skill.roles.includes(role));
