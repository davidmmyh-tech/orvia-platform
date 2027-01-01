/** The form a skill is added or changed in (docs/features/skills.md). UI only. */
import { Field, fieldAria, FormError, TextField } from "@orvistra/ui/app/form-field";
import { Button } from "@orvistra/ui/ui/button";
import { Checkbox } from "@orvistra/ui/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@orvistra/ui/ui/dialog";
import { Label } from "@orvistra/ui/ui/label";
import { Textarea } from "@orvistra/ui/ui/textarea";
import { Controller } from "react-hook-form";
import { useT } from "@/lib/i18n";
import type { Skill, Skills } from "../../shared/skills.service";
import { SKILL_BOUNDS } from "./skill.schema";
import { useSkillForm } from "./use-skills";

type Props = { workspaceId: string; data: Skills; skill: Skill | undefined; open: boolean; onOpenChange: (open: boolean) => void };

/** A skill added or changed (skills.md). UI only; see useSkillForm. */
export function SkillDialog({ workspaceId, data, skill, open, onOpenChange }: Props) {
  const { t } = useT();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{skill ? t("team.skills.form.editTitle") : t("team.skills.form.addTitle")}</DialogTitle>
          <DialogDescription>{t("team.skills.form.intro")}</DialogDescription>
        </DialogHeader>
        {/* Mounted with the dialog, so it opens with the skill's own values each time. */}
        {open && <SkillForm workspaceId={workspaceId} data={data} skill={skill} onDone={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  );
}

function SkillForm({ workspaceId, data, skill, onDone }: { workspaceId: string; data: Skills; skill: Skill | undefined; onDone: () => void }) {
  const { t } = useT();
  const { form, watched, submit, pending } = useSkillForm(workspaceId, skill, onDone);
  const { errors } = form.formState;
  const textHint = t("team.skills.form.text.hint", { count: (watched.text ?? "").trim().length, max: SKILL_BOUNDS.text });
  return (
    <form className="space-y-4" onSubmit={submit} noValidate>
      <TextField id="skill-name" label={t("team.skills.form.name")} hint={t("team.skills.form.name.hint")} maxLength={SKILL_BOUNDS.name} autoComplete="off" error={errors.name} {...form.register("name")} />
      <Field id="skill-text" label={t("team.skills.form.text")} hint={textHint} error={errors.text}>
        <Textarea {...fieldAria("skill-text", { hint: textHint, error: errors.text })} rows={8} dir="auto" placeholder={t("team.skills.form.text.example")} {...form.register("text")} />
      </Field>
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">{t("team.skills.form.for")}</legend>
        <Controller
          control={form.control}
          name="everyone"
          render={({ field }) => (
            <div className="flex items-start gap-2">
              <Checkbox id="skill-everyone" checked={field.value} disabled={pending} onCheckedChange={(checked) => field.onChange(checked === true)} />
              <Label htmlFor="skill-everyone" className="leading-snug">
                {t("team.skills.everyone")}
              </Label>
            </div>
          )}
        />
        {watched.everyone === false && (
          <Controller
            control={form.control}
            name="roles"
            render={({ field }) => (
              <ul className="grid gap-2 ps-6 sm:grid-cols-2">
                {data.forRoles.map((id) => (
                  <li key={id} className="flex items-start gap-2">
                    <Checkbox
                      id={`skill-role-${id}`}
                      checked={field.value.includes(id)}
                      disabled={pending}
                      onCheckedChange={(checked) => field.onChange(checked === true ? [...field.value.filter((each) => each !== id), id] : field.value.filter((each) => each !== id))}
                    />
                    <Label htmlFor={`skill-role-${id}`} className="leading-snug">
                      {t(`roles.${id}.name`)}
                    </Label>
                  </li>
                ))}
              </ul>
            )}
          />
        )}
        <FormError error={errors.roles?.root ?? errors.roles} />
      </fieldset>
      <FormError error={errors.root} />
      <DialogFooter>
        <Button type="button" variant="outline" disabled={pending} onClick={onDone}>
          {t("common.cancel")}
        </Button>
        <Button type="submit" loading={pending}>
          {t("team.skills.form.save")}
        </Button>
      </DialogFooter>
    </form>
  );
}
