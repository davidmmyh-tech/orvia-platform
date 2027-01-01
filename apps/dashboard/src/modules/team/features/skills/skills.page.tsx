/** The page of a workspace's own skills (docs/features/skills.md). UI only. */
import { errorKeyOf } from "@orvistra/api-client/form";
import { Loader } from "@orvistra/ui/app/loader";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Badge } from "@orvistra/ui/ui/badge";
import { Button } from "@orvistra/ui/ui/button";
import { Switch } from "@orvistra/ui/ui/switch";
import { Plus } from "lucide-react";
import { useT } from "@/lib/i18n";
import type { Skill } from "../../shared/skills.service";
import { RemoveSkillDialog } from "./remove-skill.dialog";
import { SkillDialog } from "./skill.dialog";
import { useSkills } from "./use-skills";

/**
 * A workspace's own skills (skills.md): what its people wrote about how their work should be
 * written and look, one row each, added and changed one at a time. Everyone reads them; the owner
 * and admins change them. UI only; see useSkills.
 */
export function SkillsPage({ workspaceId }: { workspaceId: string }) {
  const { t } = useT();
  const { list, open, setOpen, turn, remove } = useSkills(workspaceId);
  const data = list.data;
  const full = data !== undefined && data.skills.length >= data.max;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2">
          <h1 className="font-display text-2xl font-semibold">{t("team.skills.title")}</h1>
          <p className="max-w-prose text-muted-foreground">{t("team.skills.intro")}</p>
        </div>
        {data?.canEdit && (
          <Button disabled={full} onClick={() => setOpen({})}>
            <Plus aria-hidden />
            {t("team.skills.add")}
          </Button>
        )}
      </header>

      {list.isPending ? (
        <Loader className="py-16" label={t("team.skills.loading")} />
      ) : list.isError ? (
        <Alert variant="destructive">
          <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
            <span>
              {t("team.skills.failed")} {t(errorKeyOf(list.error))}
            </span>
            <Button variant="outline" size="sm" onClick={() => void list.refetch()}>
              {t("team.retry")}
            </Button>
          </AlertDescription>
        </Alert>
      ) : (
        <>
          {!list.data.canEdit && (
            <Alert>
              <AlertDescription>{t("team.skills.readOnly")}</AlertDescription>
            </Alert>
          )}
          {list.data.canEdit && full && (
            <Alert>
              <AlertDescription>{t("team.skills.full", { max: list.data.max })}</AlertDescription>
            </Alert>
          )}
          {turn.isError && (
            <Alert variant="destructive">
              <AlertDescription>
                {t("team.skills.turnFailed")} {t(errorKeyOf(turn.error))}
              </AlertDescription>
            </Alert>
          )}
          {list.data.skills.length === 0 ? (
            <div className="space-y-3 rounded-lg border border-dashed border-border px-6 py-12 text-center">
              <p className="font-medium">{t("team.skills.empty")}</p>
              <p className="mx-auto max-w-prose text-sm text-muted-foreground">{t(list.data.canEdit ? "team.skills.empty.hint" : "team.skills.empty.member")}</p>
              {list.data.canEdit && (
                <Button variant="outline" size="sm" onClick={() => setOpen({})}>
                  {t("team.skills.add")}
                </Button>
              )}
            </div>
          ) : (
            <ul className="space-y-3" aria-busy={list.isFetching}>
              {list.data.skills.map((skill) => (
                <SkillRow key={skill.id} skill={skill} canEdit={list.data.canEdit} turning={turn.isPending && turn.variables.id === skill.id} onTurn={() => turn.mutate(skill)} onEdit={() => setOpen({ skill })} onRemove={() => remove.ask(skill)} />
              ))}
            </ul>
          )}
          <section className="space-y-1 rounded-lg bg-muted/50 px-4 py-3 text-sm">
            <h2 className="font-medium">{t("team.skills.changes.title")}</h2>
            <p className="text-muted-foreground">{t("team.skills.changes.text")}</p>
          </section>
        </>
      )}

      {data && <SkillDialog workspaceId={workspaceId} data={data} skill={open?.skill} open={open !== null} onOpenChange={(next) => !next && setOpen(null)} />}
      <RemoveSkillDialog remove={remove} />
    </div>
  );
}

function SkillRow({ skill, canEdit, turning, onTurn, onEdit, onRemove }: { skill: Skill; canEdit: boolean; turning: boolean; onTurn: () => void; onEdit: () => void; onRemove: () => void }) {
  const { t, locale } = useT();
  const listed = new Intl.ListFormat(locale, { style: "long", type: "conjunction" });
  const who = skill.roles.length === 0 ? t("team.skills.everyone") : listed.format(skill.roles.map((id) => t(`roles.${id}.name`)));
  return (
    <li className="space-y-3 rounded-lg border border-border bg-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <h2 className="flex flex-wrap items-center gap-2 font-medium" dir="auto">
            {skill.name}
            {!skill.enabled && <Badge variant="off">{t("team.skills.off")}</Badge>}
          </h2>
          <p className="text-[13px] text-muted-foreground">{t("team.skills.who", { who })}</p>
        </div>
        {canEdit && <Switch checked={skill.enabled} disabled={turning} onCheckedChange={onTurn} aria-label={t("team.skills.useNamed", { name: skill.name })} />}
      </div>
      <p className="line-clamp-3 whitespace-pre-line text-sm" dir="auto">
        {skill.text}
      </p>
      {canEdit && (
        <div className="flex justify-end gap-1">
          <Button variant="ghost" size="sm" onClick={onEdit} aria-label={t("team.skills.editNamed", { name: skill.name })}>
            {t("team.skills.edit")}
          </Button>
          <Button variant="ghost" size="sm" onClick={onRemove} aria-label={t("team.skills.removeNamed", { name: skill.name })}>
            {t("team.skills.remove")}
          </Button>
        </div>
      )}
    </li>
  );
}
