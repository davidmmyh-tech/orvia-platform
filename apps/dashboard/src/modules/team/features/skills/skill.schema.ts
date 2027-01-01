/**
 * A skill's form. It mirrors the API's bounds in `core/team/domain/skill-rules.ts`
 * (SKILL_NAME_MAX, SKILL_TEXT_MAX, `readSkill`); the API checks again. Pure.
 */
import { z } from "zod";
import type { RoleId } from "../../shared/team.service";
import type { Skill, SkillInput } from "../../shared/skills.service";

/** SKILL_NAME_MAX, SKILL_TEXT_MAX. */
export const SKILL_BOUNDS = { name: 60, text: 1500 } as const;

export const skillSchema = z
  .object({
    name: z.string().trim().min(1, { error: "validation.required" }).max(SKILL_BOUNDS.name, { error: "validation.tooLong" }),
    text: z.string().trim().min(1, { error: "validation.required" }).max(SKILL_BOUNDS.text, { error: "validation.tooLong" }),
    /** For every role of the team; off, the roles ticked. */
    everyone: z.boolean(),
    roles: z.array(z.string()),
  })
  .superRefine((values, ctx) => {
    if (!values.everyone && values.roles.length === 0) ctx.addIssue({ code: "custom", path: ["roles"], message: "team.skills.form.roles.required" });
  });

export type SkillValues = z.infer<typeof skillSchema>;

/** The form as it opens: a new skill is for everyone; a saved one as it is. */
export const skillValues = (skill: Skill | undefined): SkillValues => ({ name: skill?.name ?? "", text: skill?.text ?? "", everyone: !skill || skill.roles.length === 0, roles: skill?.roles ?? [] });

/** What is sent: no role means every role; a new skill is on, a saved one keeps its switch. */
export const toSkillInput = (values: SkillValues, skill: Skill | undefined): SkillInput => ({
  name: values.name.trim(),
  text: values.text.trim(),
  roles: values.everyone ? [] : (values.roles as RoleId[]),
  enabled: skill?.enabled ?? true,
});
