/** The skills page's data and forms (docs/features/skills.md). No markup. */
import { zodResolver } from "@hookform/resolvers/zod";
import { useAppForm } from "@orvistra/api-client/form";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useWatch } from "react-hook-form";
import { queryClient } from "@/lib/api";
import { skillsQuery } from "../../shared/skills-queries";
import { addSkill, changeSkill, removeSkill, type Skill } from "../../shared/skills.service";
import { skillSchema, skillValues, type SkillValues, toSkillInput } from "./skill.schema";

/** The skills page's data and forms. No markup. */

const refresh = (workspaceId: string) => queryClient.invalidateQueries({ queryKey: skillsQuery(workspaceId).queryKey });

/** The list, which skill's form is open, switching one on or off, and removing one after a confirmation. */
export function useSkills(workspaceId: string) {
  const list = useQuery(skillsQuery(workspaceId));
  const [open, setOpen] = useState<{ skill?: Skill } | null>(null);
  const [asked, setAsked] = useState<Skill | null>(null);
  const turn = useMutation({
    mutationFn: (skill: Skill) => changeSkill(workspaceId, skill.id, { name: skill.name, text: skill.text, roles: skill.roles, enabled: !skill.enabled }),
    onSettled: () => void refresh(workspaceId),
  });
  const remove = useMutation({
    mutationFn: (skill: Skill) => removeSkill(workspaceId, skill.id),
    onSuccess: () => setAsked(null),
    onSettled: () => void refresh(workspaceId),
  });
  return {
    list,
    open,
    setOpen,
    turn,
    remove: {
      asked,
      ask: (skill: Skill) => {
        remove.reset();
        setAsked(skill);
      },
      cancel: () => setAsked(null),
      confirm: () => asked && remove.mutate(asked),
      pending: remove.isPending,
      error: remove.error,
    },
  };
}

/** One skill's form: added, or a saved one changed. */
export function useSkillForm(workspaceId: string, skill: Skill | undefined, onSaved: () => void) {
  const form = useAppForm<SkillValues>({ resolver: zodResolver(skillSchema), defaultValues: skillValues(skill) });
  const save = useMutation({
    mutationFn: (values: SkillValues) => {
      const body = toSkillInput(values, skill);
      return skill ? changeSkill(workspaceId, skill.id, body) : addSkill(workspaceId, body);
    },
    onSuccess: () => {
      void refresh(workspaceId);
      onSaved();
    },
    onError: (error) => form.setServerErrors(error),
  });
  const watched = useWatch({ control: form.control });
  return { form, watched, submit: form.handleSubmit((values) => save.mutate(values)), pending: save.isPending };
}
